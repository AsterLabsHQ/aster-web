import { expect, type Locator, type Page } from '@playwright/test'
import { createForms, serveCreating } from './creates'
import { recordPath, serveRecord } from './records'

const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
// A toast is a dialog too.
const form = (page: Page) => page.getByRole('dialog', { name: /^New / })
const text = (page: Page, name: string) =>
  form(page).getByRole('textbox', { name, exact: true })
const pick = (page: Page, name: string) =>
  form(page).getByRole('combobox', { name, exact: true })
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const toast = (page: Page) => page.locator('[data-toast]')
const send = (page: Page) => button(form(page), 'Create')

// WebKit can need longer for the first page of a new browser on a busy machine.
const firstPage = { timeout: 20_000 }
async function open(page: Page) {
  await serveRecord(page)
  const state = await serveCreating(page)
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await button(page, 'New item').click(firstPage)
  await expect(text(page, 'Title')).toBeFocused(firstPage)
  return state
}

async function creates(page: Page) {
  const state = await open(page)
  await expect(form(page)).toHaveAccessibleName('New Story')
  // What the project suggests is there. What nobody can write is not.
  await expect(pick(page, 'Area')).toContainText('Web')
  await expect(text(page, 'Effort (optional)')).toHaveValue('3')
  await expect(form(page).getByText('Score')).toHaveCount(0)

  await page.keyboard.press('Enter')
  await expect(form(page)).toContainText('Title cannot be empty')
  await expect(text(page, 'Title')).toBeFocused()
  await text(page, 'Title').fill('  Plan the launch ')
  // One field asks for another one.
  await expect(text(page, 'Reason (optional)')).toBeVisible()
  await pick(page, 'Urgent (optional)').click()
  await page.getByRole('option', { name: 'Yes' }).click()
  await send(page).click()
  await expect(text(page, 'Reason')).toBeFocused()
  expect(state.seen).toEqual([])
  await text(page, 'Reason').fill('The fair is in May')
  await text(page, 'Effort (optional)').fill('')
  await send(page).click()

  await expect(form(page)).toHaveCount(0)
  await expect(button(page, 'New item')).toBeFocused()
  expect(state.seen).toHaveLength(1)
  // The rest keeps what the project suggests. An empty field says so.
  expect(state.seen[0]?.body).toEqual({
    typeId: 'story',
    expectedConfigRevision: 7,
    title: 'Plan the launch',
    values: { urgent: true, reason: 'The fair is in May', effort: null },
  })
  await expect(toast(page)).toContainText('“STORY-42 Plan the launch” created')
  // The next one starts empty.
  await button(page, 'New item').click()
  await expect(text(page, 'Title')).toHaveValue('')
  await expect(text(page, 'Title')).toBeFocused()
  await expect(text(page, 'Effort (optional)')).toHaveValue('3')
  await page.keyboard.press('Escape')
  await button(toast(page), 'Open').click()
  await expect(heading(page)).toHaveAccessibleName('STORY-42')
}

async function several(page: Page) {
  const state = await open(page)
  await text(page, 'Title').fill('Plan the launch')
  await pick(page, 'Urgent (optional)').click()
  await page.getByRole('option', { name: 'Yes' }).click()
  await text(page, 'Reason').fill('The fair is in May')
  const another = form(page).getByRole('checkbox', { name: 'Create another' })
  await another.click()
  await text(page, 'Title').press('Enter')
  // The dialog stays, and what the items share stays in it.
  const said = form(page).getByRole('status')
  await expect(
    said.filter({ hasText: '“STORY-42 Plan the launch” created' }),
  ).toBeVisible()
  // It would cover the dialog in a small window.
  await expect(toast(page)).toHaveCount(0)
  await expect(text(page, 'Title')).toHaveValue('')
  await expect(text(page, 'Title')).toBeFocused()
  await expect(form(page)).not.toContainText('Title cannot be empty')
  await expect(pick(page, 'Urgent (optional)')).toContainText('Yes')
  await expect(text(page, 'Reason')).toHaveValue('The fair is in May')
  // The same title again is another item.
  await page.keyboard.type('Plan the launch')
  await another.click()
  await text(page, 'Title').press('Enter')
  await expect(form(page)).toHaveCount(0)
  await expect(button(page, 'New item')).toBeFocused()
  expect(state.seen).toHaveLength(2)
  const [first, second] = state.seen
  expect(second?.body).toEqual(first?.body)
  expect(second?.key).not.toBe(first?.key)
  // Nothing is left for the next time.
  await button(page, 'New item').click()
  await expect(text(page, 'Title')).toHaveValue('')
  await expect(pick(page, 'Urgent (optional)')).not.toContainText('Yes')
  await expect(another).not.toBeChecked()
}

async function refuses(page: Page) {
  const state = await open(page)
  await text(page, 'Title').fill('Plan the launch')
  const problem = form(page).getByRole('alert')
  state.refuse = { status: 503, code: 'unavailable' }
  await send(page).click()
  await expect(problem).toHaveText(
    'Something went wrong. Try again in a moment.',
  )
  state.refuse = { status: 403, code: 'forbidden' }
  await send(page).click()
  await expect(problem).toHaveText(
    'You don’t have permission to create items here',
  )
  // The project changed the form meanwhile.
  state.forms.story = {
    ...createForms.story,
    configRevision: 8,
    fields: [
      ...createForms.story.fields,
      {
        id: 'link',
        key: 'link',
        name: 'Link',
        kind: 'url',
        readOnly: false,
        required: true,
      },
    ],
  }
  state.refuse = { status: 409, code: 'stale_config_revision' }
  await send(page).click()
  const changed = problem.filter({ hasText: 'were just changed' })
  await expect(changed).toBeVisible()
  // The new fields come together with the message about them.
  expect(await text(page, 'Link').isVisible()).toBe(true)
  // What the person wrote stays, also when the dialog closes meanwhile.
  await button(form(page), 'Cancel').click()
  await expect(form(page)).toHaveCount(0)
  await button(page, 'New item').click()
  await expect(text(page, 'Title')).toHaveValue('Plan the launch')
  await expect(changed).toHaveCount(0)
  await text(page, 'Link').fill('https://example.com/launch')
  await text(page, 'Link').press('Enter')
  await expect(form(page)).toHaveCount(0)
  expect(state.seen.at(-1)?.body).toMatchObject({
    expectedConfigRevision: 8,
    values: { link: 'https://example.com/launch' },
  })
  // The same item keeps its key, so there are never two of it. Another item gets another one.
  const keys = state.seen.map(({ key }) => key)
  expect(keys[0]).toBeTruthy()
  expect(keys.slice(0, 3)).toEqual([keys[0], keys[0], keys[0]])
  expect(keys[3]).not.toBe(keys[0])
}

async function sends(page: Page) {
  const state = await open(page)
  await text(page, 'Title').fill('Plan the launch')
  const notes = text(page, 'Notes (optional)')
  await notes.click()
  await page.keyboard.type('Bring the poster')
  await page.keyboard.press('Enter')
  await page.keyboard.type('[ ] Call the hall')
  const task = notes.getByRole('checkbox')
  // There is always an empty line after a list.
  const lines = notes.locator('p')
  await expect(task).not.toBeChecked()
  state.refuse = { status: 503, code: 'unavailable' }
  state.held = true
  await send(page).click()
  // What is on its way does not change any more, and the text can still have the focus.
  await expect(notes).toHaveAttribute('aria-readonly', 'true')
  await notes.click()
  await page.keyboard.type(' and more')
  await expect(notes).toBeFocused()
  await expect(lines).toHaveText(['Bring the poster', 'Call the hall', ''])
  await notes.locator('label').click()
  await expect(task).not.toBeChecked()
  await notes.press('ControlOrMeta+a')
  await page.keyboard.press('ControlOrMeta+k')
  await expect(page.getByRole('toolbar')).toHaveCount(0)
  await expect(notes).toBeFocused()
  state.held = false
  await expect(form(page).getByRole('alert')).toHaveText(
    'Something went wrong. Try again in a moment.',
  )
  await expect(notes).not.toHaveAttribute('aria-readonly')
  await notes.locator('label').click()
  await expect(task).toBeChecked()
  await lines.last().click()
  await page.keyboard.type('Then rest')
  await expect(lines).toHaveText([
    'Bring the poster',
    'Call the hall',
    'Then rest',
  ])
}

async function chooses(page: Page) {
  const state = await open(page)
  await text(page, 'Title').fill('Book the room')
  await pick(page, 'Area').click()
  await page.getByRole('option', { name: 'API' }).click()
  state.refuse = { status: 400, code: 'create_form_required_role' }
  await send(page).click()
  await expect(form(page).getByRole('alert')).toHaveText(
    'This type needs more details than can be entered here',
  )
  const [area] = createForms.story.fields
  if (!area) throw Error('No field')
  state.forms.task = { ...createForms.story, typeId: 'task', fields: [area] }
  state.unread = true
  await pick(page, 'Type').click()
  await page.getByRole('option', { name: 'Task' }).click()
  await expect(form(page)).toHaveAccessibleName('New Task')
  await expect(form(page)).toContainText('Couldn’t load the fields')
  await expect(send(page)).toBeDisabled()
  state.unread = false
  await button(form(page), 'Try again').click()
  // Both types have this field, so its value stays. The message was about the other type.
  await expect(pick(page, 'Area')).toContainText('API')
  await expect(form(page).getByRole('alert')).toHaveCount(0)
  await pick(page, 'Assignee (optional)').click()
  await page.getByRole('option', { name: 'Liam Chen' }).click()
  await page.keyboard.press('Escape')
  await text(page, 'Estimate (optional)').fill('1.5')
  await expect(text(page, 'Title')).toHaveValue('Book the room')
  await send(page).click()
  await expect(form(page)).toHaveCount(0)
  expect(state.seen.at(-1)?.body).toEqual({
    typeId: 'task',
    expectedConfigRevision: 7,
    title: 'Book the room',
    values: { area: 'api' },
    assigneeIds: ['liam'],
    schedule: { estimateMinutes: 90 },
  })
}

async function lacks(page: Page) {
  const state = await open(page)
  await text(page, 'Title').fill('Plan the launch')
  state.forms.task = {
    ...createForms.story,
    typeId: 'task',
    fields: [
      {
        id: 'parts',
        key: 'parts',
        name: 'Parts',
        kind: 'compound',
        readOnly: false,
        required: true,
      },
    ],
  }
  await pick(page, 'Type').click()
  await page.getByRole('option', { name: 'Task' }).click()
  await expect(form(page).getByRole('alert')).toHaveText(
    'This type also needs Parts, which can’t be entered here yet.',
  )
  await text(page, 'Title').press('Enter')
  await expect(send(page)).toBeDisabled()
  expect(state.seen).toEqual([])
}

async function assigns(page: Page) {
  const state = await open(page)
  const { story } = createForms
  state.forms.story = {
    ...story,
    fields: [],
    requiredRoleIds: ['tester'],
    canAssignRoles: true,
    roleDefinitions: [{ id: 'tester', key: 'tester', name: 'Tester' }],
  }
  await page.reload({ waitUntil: 'commit' })
  await button(page, 'New item').click(firstPage)
  await text(page, 'Title').fill('Plan the launch')
  await send(page).click()
  await expect(pick(page, 'Tester')).toBeFocused()
  await pick(page, 'Tester').click()
  await page.getByRole('option', { name: 'Liam Chen' }).click()
  await send(page).click()
  await expect(form(page)).toHaveCount(0)
  expect(state.seen[0]?.body).toMatchObject({
    roleAssignments: { tester: ['liam'] },
  })
  // Without the right to choose, nobody can make one here.
  state.forms.story = { ...story, fields: [], requiredRoleIds: ['tester'] }
  await page.reload({ waitUntil: 'commit' })
  await button(page, 'New item').click(firstPage)
  await expect(form(page)).toContainText(
    'only project administrators can choose them',
  )
  await expect(send(page)).toBeDisabled()
}

async function depends(page: Page) {
  const state = await open(page)
  const { story } = state.forms
  const yes = { fieldId: 'urgent', equals: true }
  state.forms.story = {
    ...story,
    fields: story.fields.map((one) =>
      one.id === 'effort'
        ? { ...one, readOnlyWhen: yes }
        : one.id === 'reason'
          ? { ...one, visibleWhen: yes }
          : one,
    ),
  }
  await page.reload({ waitUntil: 'commit' })
  await button(page, 'New item').click(firstPage)
  await text(page, 'Title').fill('Plan the launch')
  await expect(form(page).getByText(/^Reason/)).toHaveCount(0)
  await text(page, 'Effort (optional)').fill('8')
  const urgent = pick(page, 'Urgent (optional)')
  await urgent.click()
  await page.getByRole('option', { name: 'Yes' }).click()
  await text(page, 'Reason').fill('The fair is in May')
  // The project suggests three. Nobody can enter another number now.
  const effort = form(page).getByRole('group', { name: 'Effort', exact: true })
  await expect(effort).toContainText('3')
  await expect(effort.getByRole('textbox')).toHaveCount(0)
  // What somebody wrote comes back with the field.
  await urgent.click()
  await page.getByRole('option', { name: 'No' }).click()
  await expect(text(page, 'Effort (optional)')).toHaveValue('8')
  await expect(form(page).getByText(/^Reason/)).toHaveCount(0)
  await urgent.click()
  await page.getByRole('option', { name: 'Yes' }).click()
  await expect(text(page, 'Reason')).toHaveValue('The fair is in May')
  await send(page).click()
  await expect(form(page)).toHaveCount(0)
  expect(state.seen[0]?.body.values).toEqual({
    urgent: true,
    reason: 'The fair is in May',
  })
}

async function shows(page: Page) {
  const { state } = await serveRecord(page)
  const yes = { fieldId: 'urgent', equals: true }
  const add = (name: string, more: object) => {
    const id = name.toLowerCase()
    const known = { id, key: id, name, kind: 'text', readOnly: false }
    state.moreFields.push({ ...known, ...more })
  }
  add('Cause', { visibleWhen: yes })
  add('Remedy', { readOnlyWhen: yes })
  await page.goto(recordPath, { waitUntil: 'commit' })
  await expect(button(page, /^Edit Cause/)).toBeVisible(firstPage)
  await expect(page.getByText('Remedy', { exact: true })).toBeVisible()
  await expect(button(page, /^Edit Remedy/)).toHaveCount(0)
  await button(page, /^Edit Urgent/).click()
  await page.getByRole('option', { name: 'No' }).click()
  await expect(button(page, /^Edit Remedy/)).toBeVisible()
  await expect(page.getByText('Cause', { exact: true })).toHaveCount(0)
}

async function reads(page: Page) {
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(
    2,
    firstPage,
  )
  await expect(button(page, 'New item')).toHaveCount(0)
}

export const createFlows = [
  ['a project makes a new item', 'editor', creates],
  ['several new items come one after the other', 'editor', several],
  ['a new item keeps what a person wrote', 'editor', refuses],
  ['a new item stays as it is while it is sent', 'editor', sends],
  ['a new item asks for the fields of its type', 'editor', chooses],
  ['a new item says what it cannot take', 'editor', lacks],
  ['a new item asks for the people of a role', 'admin', assigns],
  ['the fields of a new item depend on each other', 'editor', depends],
  ['the fields of an item depend on each other', 'editor', shows],
  ['a viewer makes no items', 'viewer', reads],
] as const
