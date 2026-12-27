import { expect, type Locator, type Page } from '@playwright/test'
import { serveCreating } from './creates'
import { record, recordId } from './records'
import { listTypes, rowsInAll, serveList } from './record-list'
import { member, modules, projects } from './session'
import { sprints } from './sprints'

const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const table = (page: Page) => page.getByRole('grid', { name: 'Work items' })
const row = (page: Page, name: string) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name, exact: true }) })
const story = (number: number) => 'Story number ' + String(number)
// Cells beyond the edge of the table do not exist.
async function cell(page: Page, name: string, column: string) {
  const index = await table(page)
    .getByRole('columnheader', { name: column, exact: true })
    .getAttribute('aria-colindex')
  return row(page, name).locator(`[aria-colindex="${String(index)}"]`)
}
const address = '/s/design/p/apollo/m/story'

async function open(page: Page, role?: string) {
  const server = await serveList(page, role)
  await page.goto(address, { waitUntil: 'commit' })
  await expect(row(page, story(1))).toHaveCount(1, { timeout: 20_000 })
  return server
}

async function scrolls(page: Page) {
  const { state } = await serveList(page)
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Story' })
    .click({ timeout: 20_000 })
  await expect(page).toHaveURL(address)
  await expect(page).toHaveTitle('Story')
  await expect(row(page, story(1))).toHaveCount(1)
  await expect(table(page)).toHaveAttribute(
    'aria-rowcount',
    String(rowsInAll + 1),
  )
  expect(state.questions[0]).toEqual({
    typeIds: ['story'],
    fieldSorts: [{ property: 'manual', direction: 'asc' }],
    offset: 0,
    limit: 100,
    includeTotal: true,
  })
  const first = state.rows.slice(0, 100).map(({ id }) => id)
  expect(state.capabilities).toContainEqual(first)
  expect(state.targets.flat()).toContain(first[3])
  expect(state.targets.flat()).not.toContain(first[2])
  await expect(row(page, story(6))).toContainText('Waiting for design')
  // What holds an item up never hides its status.
  for (const [number, sign] of [
    [8, 'Frozen'],
    [9, 'Terminated'],
  ] as const) {
    const status = await cell(page, story(number), 'Status')
    await expect(status.getByText('Open', { exact: true })).toBeVisible()
    await expect(status.getByText(sign, { exact: true })).toBeAttached()
  }
  // The far end comes without what lies between.
  await table(page).focus()
  await page.keyboard.press('Control+End')
  await expect(row(page, story(240))).toHaveCount(1)
  expect(state.questions.map(({ offset }) => offset)).toContain(200)
}

async function asks(page: Page) {
  const { state, holdAnswers } = await open(page)
  const last = () => state.questions.at(-1)
  // The rows from before stay until the answer is here.
  const answer = holdAnswers()
  await button(page, 'Search work items').click()
  await page.getByRole('searchbox').fill('number 24')
  await expect.poll(() => last()?.search).toBe('number 24')
  await expect(row(page, story(1))).toHaveCount(1)
  answer()
  await expect(row(page, story(1))).toHaveCount(0)
  await expect(table(page)).toHaveAttribute('aria-rowcount', '3')
  await page.getByRole('searchbox').fill('nothing like this')
  await expect(page.getByText('No work items match')).toBeVisible()
  await page.getByRole('searchbox').fill('')
  await expect(row(page, story(1))).toHaveCount(1)

  await table(page).getByRole('button', { name: 'Title', exact: true }).click()
  await expect
    .poll(() => last()?.fieldSorts)
    .toEqual([{ property: 'title', direction: 'asc' }])
  await expect(
    table(page).getByRole('columnheader', { name: 'Title' }),
  ).toHaveAttribute('aria-sort', 'ascending')
  // Formula ordering is separate from the list's field sorts.
  await expect(
    table(page).getByRole('button', { name: 'Score', exact: true }),
  ).toHaveCount(0)

  await button(page, 'Filter').click()
  await page.getByRole('option', { name: 'Area' }).click()
  // The list of its values opens at once.
  await page.getByRole('option', { name: 'App' }).click()
  await expect
    .poll(() => last()?.filter)
    .toEqual({ fieldId: 'area', operator: 'any_of', value: ['app'] })
  await expect(table(page)).toHaveAttribute('aria-rowcount', '121')

  await page.keyboard.press('Escape')
  await button(page, 'Add condition').click()
  await page.getByRole('option', { name: 'Status', exact: true }).click()
  await page.getByRole('option', { name: 'In progress' }).click()
  await expect
    .poll(() => last()?.filter)
    .toEqual({
      all: [
        { fieldId: 'area', operator: 'any_of', value: ['app'] },
        { property: 'status', operator: 'any_of', value: ['doing'] },
      ],
    })
  await expect(table(page)).toHaveAttribute('aria-rowcount', '41')
}

async function plans(page: Page) {
  const { state } = await serveList(page)
  await page.route('/open/v1/projects/apollo/workspace', async (route) => {
    await route.fulfill({
      json: {
        project: projects[0],
        configRevision: 1,
        role: 'editor',
        types: [
          ...listTypes,
          {
            id: 'sprint',
            name: 'Sprint',
            isTask: false,
            fields: [],
            sprint: { itemRelationIds: ['in-sprint'] },
          },
        ],
        modules,
        relations: [
          {
            id: 'in-sprint',
            name: 'Items',
            reverseName: 'Sprint',
            sourceTypeId: 'sprint',
            targetTypeId: 'story',
          },
        ],
      },
    })
  })
  await page.route('/open/v1/projects/apollo/sprints*', (route) =>
    route.fulfill({ json: { items: sprints } }),
  )
  await page.goto(address, { waitUntil: 'commit' })
  await expect(row(page, story(1))).toHaveCount(1, { timeout: 20_000 })
  const last = () => state.questions.at(-1)?.filter
  await button(page, 'Filter').click()
  await page.getByRole('option', { name: 'Sprint', exact: true }).click()
  await expect(page.getByRole('option')).toHaveText([
    'Active sprints',
    'Spring release',
    'Summer release',
    'Winter release',
  ])
  await page.getByRole('option', { name: 'Active sprints' }).click()
  await expect
    .poll(last)
    .toEqual({ property: 'sprint', operator: 'any_of', value: ['active'] })
  await expect(row(page, story(1))).toHaveCount(1)
  await expect(row(page, story(9))).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  // The table has no column for it, because the rows do not say their sprint.
  await expect(
    table(page).getByRole('columnheader', { name: 'Sprint' }),
  ).toHaveCount(0)
}

async function edits(page: Page) {
  const { state } = await open(page)
  await page.setViewportSize({ width: 2400, height: 900 })
  const effort = await cell(page, story(1), 'Effort')
  await effort.dblclick()
  const field = table(page).getByRole('textbox')
  await field.fill('7.5')
  await field.press('Enter')
  await expect(effort).toHaveText('7.5')
  await expect.poll(() => state.changes.length).toBe(1)
  await expect(effort).not.toHaveAttribute('aria-busy', 'true')
  expect(state.changes[0]).toEqual({
    revision: '1'.padStart(64, '0'),
    values: { effort: 7.5 },
  })
  // Somebody else was faster. The page shows what they left.
  const [stale] = state.rows
  if (!stale) throw Error('LIST_EMPTY')
  state.beforeSave = () => {
    stale.revision = '9'.padStart(64, '0')
    stale.values = { ...stale.values, effort: 40 }
  }
  await effort.dblclick()
  await field.fill('8')
  await field.press('Enter')
  await expect(effort).toHaveText('40')
  await expect(page.getByText(/Somebody else/).first()).toBeVisible()
  expect(state.changes).toHaveLength(2)

  // While the cell was open the grant was revoked. Even a 403 must update the row.
  const sixth = state.rows[5]
  if (!sixth) throw Error('LIST_SHORT')
  // The type has a transition, but this item's target refuses it.
  await (await cell(page, sixth.title, 'Status')).dblclick()
  await expect(page.getByRole('combobox')).toHaveCount(0)
  const lost = await cell(page, story(6), 'Effort')
  await lost.dblclick()
  await field.fill('11')
  state.beforeSave = () => {
    state.blocked.add(sixth.id)
    sixth.values.effort = 25
    sixth.revision = 'a'.repeat(64)
  }
  await field.press('Enter')
  await expect(lost).toHaveText('25')
  await expect(page.getByText(/don’t have permission/).first()).toBeVisible()
  expect(state.changes).toHaveLength(3)

  // The second item allows ordinary changes except to Effort. A one-line cell
  // would also lose the breaks in Goal. The fourth item allows only transitions.
  for (const [name, column] of [
    [story(3), 'Effort'],
    [story(2), 'Effort'],
    [story(2), 'Goal'],
    [story(4), 'Effort'],
    [story(6), 'Effort'],
    [story(8), 'Effort'],
    [story(9), 'Effort'],
  ] as const) {
    await (await cell(page, name, column)).dblclick()
    await expect(field).toHaveCount(0)
  }
  expect(state.changes).toHaveLength(3)
}

// Several items change with one request, or none of them does.
async function together(page: Page) {
  const { state } = await open(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const check = (name: string) =>
    row(page, name).getByRole('checkbox', { name: /^Select/ })
  await check(story(1)).click()
  await check(story(4)).click()
  const bar = page.getByRole('toolbar', { name: 'Bulk actions' })
  await button(bar, 'Mark done').click()
  await button(page.getByRole('dialog'), 'Review changes').click()
  await button(page.getByRole('dialog'), 'Apply changes').click()
  await expect(row(page, story(1))).toContainText('Closed')
  await expect(row(page, story(4))).toContainText('Closed')
  await expect(check(story(1))).not.toBeChecked()
  expect(
    state.batches.map((batch) => batch.map(({ status }) => status)),
  ).toEqual([['closed', 'closed']])
  expect(state.previews).toEqual(state.batches)
  // The workflow does not lead there from the status of the second one.
  await check(story(7)).click()
  await check(story(2)).click()
  await expect(check(story(2))).toBeChecked()
  await expect(button(bar, 'Mark done')).toHaveCount(0)
  expect(state.previews).toHaveLength(1)
  await expect(check(story(7))).toBeChecked()
  await expect(row(page, story(7))).toContainText('In progress')
  expect(state.batches).toHaveLength(1)

  // The thirteenth item can make the move on its own, but not in a batch.
  await check(story(2)).click()
  await check(story(13)).click()
  await expect(check(story(13))).toBeChecked()
  await expect(button(bar, 'Mark done')).toHaveCount(0)
  await check(story(13)).click()

  // A permitted selection can still fail its preview. The selection stays
  // and the latest rows and rights replace the ones that allowed the action.
  await check(story(10)).click()
  await expect(button(bar, 'Mark done')).toBeVisible()
  const tenth = state.rows[9]
  if (!tenth) throw Error('LIST_SHORT')
  state.beforeSave = () => {
    state.blocked.add(tenth.id)
    tenth.title = 'Already reassigned'
    tenth.revision = 'b'.repeat(64)
  }
  await button(bar, 'Mark done').click()
  await button(page.getByRole('dialog'), 'Review changes').click()
  await expect(page.getByRole('dialog')).toContainText('don’t have permission')
  await expect(button(page.getByRole('dialog'), 'Apply changes')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(check(tenth.title)).toBeChecked()
  await expect(check(story(7))).toBeChecked()
  await expect(row(page, story(7))).toContainText('In progress')
  await expect(button(bar, 'Mark done')).toHaveCount(0)
  expect(state.previews).toHaveLength(2)
  expect(state.batches).toHaveLength(1)

  // Row one is complete already. The command and its confirmation count only row seven.
  await check(tenth.title).click()
  await check(story(1)).click()
  await button(bar, 'Mark done').click()
  await button(page.getByRole('dialog'), 'Review changes').click()
  await expect(page.getByRole('dialog')).toContainText(
    '1 item will stay unchanged',
  )
  await button(page.getByRole('dialog'), 'Apply changes').click()
  await expect(row(page, story(7))).toContainText('Closed')
  await expect(check(story(1))).toBeChecked()
  await expect(page.getByText('1 item changed', { exact: true })).toBeVisible()
  expect(state.batches.at(-1)?.map(({ id }) => id)).toEqual([state.rows[6]?.id])
}

async function tasks(page: Page) {
  await page.clock.setFixedTime('2026-12-16T10:00:00')
  const { state } = await serveList(page)
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/s/design/p/apollo/m/task', { waitUntil: 'commit' })
  const title = 'Prepare the brief'
  await expect(row(page, title)).toBeVisible({ timeout: 20_000 })
  const estimate = await cell(page, title, 'Estimate')
  const dates = await cell(page, title, 'Schedule')
  await expect(dates).toHaveText('Dec 15 → Dec 17')
  await expect(estimate).toHaveText('1.5 h')
  await estimate.dblclick()
  const field = table(page).getByRole('textbox')
  await field.fill('2.25')
  await field.press('Enter')
  await expect
    .poll(() => state.changes)
    .toEqual([
      {
        revision: '1'.padStart(64, '0'),
        schedule: {
          startDate: '2026-12-15',
          dueDate: '2026-12-17',
          estimateMinutes: 135,
        },
      },
    ])
  await expect(estimate).toHaveText('2.25 h')
  await expect(estimate).not.toHaveAttribute('aria-busy', 'true')
  const picked = state.rows.filter(({ typeId }) => typeId === 'task')
  const assignments = picked.map(({ id, revision }) => ({
    id,
    revision,
    assigneeIds: [member.memberId],
  }))
  for (const task of picked)
    await row(page, task.title).getByRole('checkbox').click()
  await button(
    page.getByRole('toolbar', { name: 'Bulk actions' }),
    'Assign to me',
  ).click()
  await button(page.getByRole('dialog'), 'Review changes').click()
  await button(page.getByRole('dialog'), 'Apply changes').click()
  await expect.poll(() => state.batches).toEqual([assignments])
  expect(state.previews).toEqual(state.batches)
  for (const task of picked)
    await expect(row(page, task.title).getByRole('checkbox')).not.toBeChecked()
  await expect(estimate).toHaveText('2.25 h')

  const tabs = page.getByRole('tablist', { name: 'View tabs' })
  await tabs.getByRole('tab', { name: 'Gantt' }).click()
  const chart = page.getByRole('grid', { name: 'Plan Gantt' })
  await expect(
    button(chart, /^Prepare the brief, starts Dec 15, ends Dec 17/),
  ).toBeInViewport()
  // Two rows do not fill the frame, but its days do.
  const today = page.locator('[data-timeline-today]')
  await expect
    .poll(async () => (await today.boundingBox())?.height ?? 0)
    .toBeGreaterThan(400)
  await tabs.getByRole('tab', { name: 'Calendar' }).click()
  const task = button(page, 'Prepare the brief, Dec 15 → Dec 17, In progress')
  await expect(task).toBeVisible()
  // Only the due day was set for the second task.
  await expect(
    button(page, 'Share the brief, Dec 18, In progress'),
  ).toBeVisible()
  const within = { startDate: '2026-11-29', endDate: '2027-01-02' }
  expect(state.questions.at(-1)?.filter).toEqual({
    any: [
      { property: 'start_date', operator: 'within', value: within },
      { property: 'due_date', operator: 'within', value: within },
      {
        all: [
          { property: 'start_date', operator: 'lte', value: within.endDate },
          { property: 'due_date', operator: 'gte', value: within.startDate },
        ],
      },
    ],
  })
  await button(page, 'Later dates').click()
  await expect
    .poll(() => state.questions.at(-1)?.filter?.any?.[0]?.value)
    .toEqual({
      startDate: '2026-12-27',
      endDate: '2027-02-06',
    })
  await expect(task).toHaveCount(0)
  await tabs.getByRole('tab', { name: 'Table', exact: true }).click()
  await expect(estimate).toHaveText('2.25 h')
}

// The drawer shows the item of the address, and what it saves is in the list.
async function opens(page: Page) {
  // The drawer stands beside the table.
  await page.setViewportSize({ width: 1600, height: 900 })
  const { state, item } = await open(page)
  await button(table(page), record.title).click()
  await expect(page).toHaveURL(address + '?record=' + recordId)
  const drawer = page.getByRole('dialog', { name: 'STORY-42 ' + record.title })
  await expect(button(drawer, /^Edit Status/)).toContainText('Open')
  await button(drawer, /^Edit Status/).click()
  await page.getByRole('option', { name: 'In progress' }).click()
  await expect(row(page, record.title)).toContainText('In progress')
  expect(item.record.status).toBe('doing')
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(page).toHaveURL(address)
  await expect(table(page)).toBeFocused()
  // Closing went back, so the item lies ahead and nothing is there twice.
  await page.goForward()
  await expect(drawer).toBeVisible()
  await page.goBack()
  await expect(drawer).toHaveCount(0)
  // An address of its own, with an item far down the list.
  const far = state.rows[200]
  if (!far) throw Error('LIST_SHORT')
  await page.goto(address + '?record=' + far.id, { waitUntil: 'commit' })
  await expect(row(page, story(201))).toHaveCount(1, { timeout: 20_000 })
  expect(state.questions.map(({ positionOf }) => positionOf)).toContain(far.id)
  expect(
    state.questions.find(({ positionOf }) => positionOf === far.id),
  ).toEqual({
    typeIds: ['story'],
    fieldSorts: [{ property: 'manual', direction: 'asc' }],
    limit: 1,
    includeTotal: false,
    positionOf: far.id,
  })
  // Nothing lies behind it, so closing stays with the list.
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(address)
  await expect(row(page, story(201))).toHaveCount(1)
  // The way over the page of the item leads back to the open drawer, and out of it.
  await button(table(page), story(201)).click()
  const other = page.getByRole('dialog', { name: far.title })
  await button(other, 'Open the full page').click()
  await expect(page).toHaveURL('/s/design/p/apollo/r/' + far.id)
  await page.goBack()
  await expect(page).toHaveURL(address + '?record=' + far.id)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(address)
  await page.goForward()
  await expect(page).toHaveURL(address + '?record=' + far.id)
}

async function fails(page: Page) {
  const { state } = await serveList(page)
  state.failing = true
  await page.goto(address, { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await expect(main.getByText('Couldn’t load this view')).toBeVisible({
    timeout: 20_000,
  })
  state.failing = false
  await button(main, 'Try again').click()
  await expect(row(page, story(1))).toHaveCount(1)
  // The rows that are there stay when the next answer does not come.
  state.failing = true
  await button(page, 'Search work items').click()
  await page.getByRole('searchbox').fill('number 240')
  const again = button(page, 'Couldn’t load more. Try again')
  await expect(again).toBeVisible()
  await expect(row(page, story(1))).toHaveCount(1)
  state.failing = false
  await again.click()
  await expect(row(page, story(240))).toHaveCount(1)
  await expect(row(page, story(1))).toHaveCount(0)
  await expect(again).toHaveCount(0)

  await page.goto('/s/design/p/apollo/m/nowhere', { waitUntil: 'commit' })
  await expect(page).toHaveTitle('This page isn’t available', {
    timeout: 20_000,
  })
}

async function makes(page: Page) {
  const { state } = await open(page)
  const { seen } = await serveCreating(page)
  await button(page, 'New item').click()
  const dialog = page.getByRole('dialog', { name: 'New Story' })
  const title = dialog.getByRole('textbox', { name: 'Title', exact: true })
  await expect(title).toBeFocused({ timeout: 20_000 })
  // The list has only one type.
  await expect(dialog.getByRole('combobox', { name: 'Area' })).toBeVisible()
  await expect(dialog.getByRole('combobox', { name: 'Type' })).toHaveCount(0)
  // The list asks again after each item, also behind a dialog that stays.
  const another = dialog.getByRole('checkbox', { name: 'Create another' })
  await another.click()
  await title.fill('Plan the launch')
  const before = state.questions.length
  await title.press('Enter')
  await expect(dialog.getByText('Plan the launch” created')).toBeVisible()
  await expect.poll(() => state.questions.length).toBeGreaterThan(before)
  await another.click()
  await title.fill('Plan the party')
  const asked = state.questions.length
  await title.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'New item')).toBeFocused()
  expect(seen).toHaveLength(2)
  await expect.poll(() => state.questions.length).toBeGreaterThan(asked)
  // The new item opens beside the list.
  await button(page.locator('[data-toast]'), 'Open').click()
  await expect(page).toHaveURL(address + '?record=' + recordId)
  await expect(page.getByRole('dialog', { name: record.title })).toBeVisible()
}

async function reads(page: Page) {
  const { state } = await open(page, 'viewer')
  await page.setViewportSize({ width: 2400, height: 900 })
  // The list of the choices lies beside the table.
  const editor = page.getByRole('combobox').or(table(page).getByRole('textbox'))
  for (const column of ['Status', 'Effort']) {
    await (await cell(page, story(1), column)).dblclick()
    await expect(editor).toHaveCount(0)
  }
  await expect(button(page, 'New item')).toHaveCount(0)
  await row(page, story(1)).getByRole('rowheader').focus()
  await page.keyboard.press('F2')
  await expect(editor).toHaveCount(0)
  expect(state.changes).toEqual([])
}

export const listFlows = [
  ['a list opens at any place', 'editor', scrolls],
  ['a list asks for what the query says', 'editor', asks],
  ['a list shows what is in the active sprints', 'editor', plans],
  ['a list saves a cell', 'editor', edits],
  ['a list changes several items together', 'editor', together],
  ['a list saves task hours and keeps the dates', 'editor', tasks],
  ['a list opens an item beside it', 'editor', opens],
  ['a list goes on after a failure', 'editor', fails],
  ['a list makes a new item', 'editor', makes],
  ['a viewer reads a list', 'viewer', reads],
] as const
