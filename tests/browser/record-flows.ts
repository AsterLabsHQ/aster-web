import { expect, type Locator, type Page } from '@playwright/test'
import { recordId, recordPath, serveRecord } from './records'

const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const title = (page: Page) => page.getByRole('heading', { level: 2 })
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const toast = (page: Page) => page.locator('[data-toast]')
// The answer of the server is on the screen.
const settled = (page: Page) =>
  expect(page.getByRole('status', { name: 'Saving' })).toHaveCount(0)
const tab = (page: Page, name: string) => page.getByRole('tab', { name })

// WebKit can need longer for the first page of a new browser on a busy machine.
const firstPage = { timeout: 20_000 }
async function open(page: Page) {
  const server = await serveRecord(page)
  await page.goto(recordPath, { waitUntil: 'commit' })
  await expect(title(page)).toHaveText(
    'Export the plan as a spreadsheet',
    firstPage,
  )
  return server
}

async function rename(page: Page, text: string) {
  await button(page, 'Edit title').click()
  const field = page.getByRole('textbox', { name: 'Title' })
  await field.fill(text)
  await field.press('Enter')
}

// Every text that a part of the page shows from now on, also for a moment only.
async function record(target: Locator) {
  const texts = await target.evaluateHandle((node) => {
    const seen = [node.textContent]
    new MutationObserver(() => {
      seen.push(node.textContent)
    }).observe(node, { childList: true, characterData: true, subtree: true })
    return seen
  })
  return async () => [...new Set(await texts.jsonValue())]
}

async function saves(page: Page) {
  const { state, holdChanges } = await open(page)
  await expect(page).toHaveTitle('STORY-42 Export the plan as a spreadsheet')
  await expect(heading(page)).toHaveAccessibleName('STORY-42')
  // The item is a page below its project.
  await expect(
    page.getByRole('link', { name: 'Apollo' }).first(),
  ).toHaveAttribute('aria-current', 'true')
  // The server computes it.
  await expect(page.locator('dd', { hasText: '12.50' })).toBeVisible()
  await expect(button(page, /^Edit Score/)).toHaveCount(0)
  // The second save waits for the revision that the first one leaves.
  const answer = holdChanges()
  await rename(page, 'Export the roadmap')
  await expect(title(page)).toHaveText('Export the roadmap')
  // The focus stays, but nobody can edit the title before the answer.
  await expect(button(page, 'Edit title')).toBeDisabled()
  await expect(button(page, 'Edit title')).toBeFocused()
  await expect.poll(() => state.seen.length).toBe(1)
  await button(page, /^Edit Effort/).click()
  const effort = page.getByRole('textbox', { name: 'Effort' })
  await effort.fill('12.5')
  await effort.press('Enter')
  await expect(button(page, /^Edit Effort/)).toContainText('12.5')
  await expect(title(page)).toHaveText('Export the roadmap')
  expect(state.seen).toHaveLength(1)
  // The old value does not come back when the answers arrive.
  const titles = await record(title(page))
  const efforts = await record(button(page, /^Edit Effort/))
  answer()
  await settled(page)
  expect(await titles()).toHaveLength(1)
  expect(await efforts()).toHaveLength(1)
  await button(page, /^Edit Status/).click()
  await expect(page.getByRole('option')).toHaveText(['Open', 'In progress'])
  await page.getByRole('option', { name: 'In progress' }).click()
  await expect(button(page, /^Edit Status/)).toContainText('In progress')
  await settled(page)
  expect(state.record).toMatchObject({
    title: 'Export the roadmap',
    status: 'doing',
  })
  expect(
    state.seen.map(({ revision, ...change }) => {
      expect(revision).toMatch(/^[0-9a-f]{64}$/)
      return change
    }),
  ).toEqual([
    { title: 'Export the roadmap' },
    { values: { effort: 12.5 } },
    { status: 'doing' },
  ])
  // The next step of the workflow.
  await button(page, /^Edit Status/).click()
  await expect(page.getByRole('option')).toHaveText(['In progress', 'Closed'])
  await page.keyboard.press('Escape')
  await expect(toast(page)).toHaveCount(0)
}

async function cut(page: Page) {
  await open(page)
  const long = 'Finance finds every number of the quarter in one place. '
  const goal = long.repeat(8).trim()
  await button(page, /^Edit Goal/).click()
  const field = page.getByRole('textbox', { name: 'Goal' })
  await field.fill(goal)
  await field.press('Enter')
  await settled(page)
  const tip = page.getByRole('tooltip')
  await button(page, /^Edit Goal/).hover()
  await expect(tip).toHaveText(goal)
  await button(page, /^Edit Effort/).hover()
  await expect(tip).toHaveCount(0)
}

async function conflict(page: Page) {
  const { state, changeBehind, holdChanges } = await open(page)
  changeBehind({ title: 'Export everything' })
  const answer = holdChanges()
  await rename(page, 'Export the roadmap')
  // Decided over the same old state, so it must not follow the refused one.
  await button(page, /^Edit Effort/).click()
  const effort = page.getByRole('textbox', { name: 'Effort' })
  await effort.fill('12.5')
  await effort.press('Enter')
  answer()
  await expect(toast(page).first()).toContainText(
    'Somebody else changed this item',
  )
  await expect(title(page)).toHaveText('Export everything')
  await settled(page)
  await expect(button(page, /^Edit Effort/)).toContainText('90')
  expect(state.seen).toHaveLength(1)
  await rename(page, 'Export the roadmap')
  await expect(title(page)).toHaveText('Export the roadmap')
  await settled(page)
  expect(state.record.title).toBe('Export the roadmap')
  state.refuse = { status: 403, code: 'record_action_forbidden' }
  await rename(page, 'Export nothing')
  await expect(
    toast(page).filter({ hasText: 'You don’t have permission' }),
  ).toBeVisible()
  await expect(title(page)).toHaveText('Export the roadmap')
}

async function comments(page: Page) {
  const { state, holdChanges } = await open(page)
  await tab(page, 'Comments').click()
  const feed = page.getByRole('tabpanel', { name: 'Comments' })
  await expect(feed).toContainText('Finance needs every column.')
  const field = page.getByRole('textbox', { name: 'Comment' })
  await field.click()
  await field.pressSequentially('Done on Friday')
  state.refuse = { status: 500, code: 'internal' }
  await button(page, 'Post comment').click()
  await expect(toast(page)).toContainText('Couldn’t save the comment')
  await expect(field).toHaveText('')
  await expect(feed).toContainText('Not sent')
  await expect(feed).toContainText('Done on Friday')
  // The answer to the comment is enough to show it.
  state.unread = true
  await button(page, 'Try again').click()
  await expect(feed).not.toContainText('Not sent')
  await expect(feed.getByText('Done on Friday')).toHaveCount(1)
  // Only a reading says that the own comment can be corrected.
  state.unread = false
  await page.reload({ waitUntil: 'commit' })
  await tab(page, 'Comments').click()
  await expect(button(page, 'Comment actions')).toHaveCount(1)
  await expect(feed.getByText('Done on Friday')).toHaveCount(1)
  // The second attempt cannot add the comment twice.
  expect(state.keys).toHaveLength(2)
  expect(state.keys[0]).toBeTruthy()
  expect(state.keys[1]).toBe(state.keys[0])
  // A second press sends the same text only once.
  const answer = holdChanges()
  // The menu shows while the pointer is on the comment.
  await feed.getByText('Done on Friday').hover()
  await button(page, 'Comment actions').click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  const editor = feed.getByRole('textbox')
  await editor.fill('Done on Monday')
  await page.keyboard.press('Control+Enter')
  await page.keyboard.press('Control+Enter')
  // The new text stands there while it is on its way.
  await expect(editor).toHaveCount(0)
  await expect(feed).toContainText('Done on Monday')
  await expect(feed.getByText('Sending…').first()).toBeVisible()
  answer()
  await expect(feed).toContainText('Edited')
  expect(state.corrections).toBe(1)
  // A refused text keeps its place, and saving it again needs no other change.
  state.refuse = { status: 500, code: 'internal' }
  await feed.getByText('Done on Monday').hover()
  await button(page, 'Comment actions').click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await editor.fill('Done on Sunday')
  // The other tab goes on with the text that was just typed.
  await page.getByRole('tab', { name: 'Activity' }).click()
  // For a moment both tabs are on the page.
  await expect(
    page
      .getByRole('tabpanel', { name: 'Activity' })
      .getByRole('textbox', { name: 'Edit comment' }),
  ).toHaveText('Done on Sunday')
  await page.getByRole('tab', { name: 'Comments' }).click()
  await expect(editor).toHaveText('Done on Sunday')
  await editor.click()
  await page.keyboard.press('Control+Enter')
  await expect(feed.getByRole('alert')).toBeVisible()
  await expect(feed).toContainText('Done on Sunday')
  await button(feed, 'Edit').click()
  await expect(editor).toHaveText('Done on Sunday')
  await page.keyboard.press('Control+Enter')
  await expect(editor).toHaveCount(0)
  await expect(feed.getByRole('alert')).toHaveCount(0)
  await expect.poll(() => state.corrections).toBe(3)
  expect(state.comments[0]?.body).toBe('Done on Sunday')
  // The next page fails once.
  state.unread = true
  await button(page, 'Show earlier comments').click()
  await button(page, 'Couldn’t load more. Try again').waitFor()
  state.unread = false
  await button(page, 'Couldn’t load more. Try again').click()
  await expect(feed.getByRole('listitem').first()).toContainText(
    'Which columns?',
  )
}

async function choose(page: Page, name: string) {
  await button(page, /^Edit Status/).click()
  await page.getByRole('option', { name }).click()
}
// The first step asks for nothing, the second one has a form.
async function close(page: Page) {
  await choose(page, 'In progress')
  await settled(page)
  await choose(page, 'Closed')
  const dialog = page.getByRole('dialog', { name: 'Close the story' })
  const reason = dialog.getByRole('textbox', { name: 'Reason' })
  await expect(reason).toBeFocused()
  return { dialog, reason, move: dialog.getByRole('button', { name: 'Move' }) }
}

async function step(page: Page) {
  const { state, holdChanges } = await open(page)
  const status = button(page, /^Edit Status/)
  const { dialog, reason, move } = await close(page)
  await expect(dialog).toContainText('Needed to move this item to “Closed”.')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(status).toBeFocused()
  await choose(page, 'Closed')
  await expect(reason).toBeFocused()
  // The item has these values already.
  const due = dialog.getByRole('button', { name: /^Due/ })
  await expect(due).toContainText('2027-03-05')
  // The dates open above the dialog, where the pointer reaches them.
  await due.click()
  await page.getByRole('button', { name: /March 9, 2027/ }).click()
  await expect(due).toContainText('2027-03-09')
  await expect(due).toBeFocused()
  const effort = dialog.getByRole('textbox', { name: 'Effort (optional)' })
  await expect(effort).toHaveValue('90')
  await move.click()
  await expect(dialog.getByRole('alert')).toHaveText('Reason cannot be empty')
  await expect(reason).toBeFocused()
  await effort.fill('')
  await reason.fill('Shipped')
  state.refuse = { status: 503, code: 'busy' }
  await move.click()
  // Nothing that the person wrote is lost.
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(reason).toHaveValue('Shipped')
  const answer = holdChanges()
  await move.click()
  await expect(dialog.getByRole('button', { name: 'Saving' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.click(4, 4)
  await expect(dialog).toBeVisible()
  answer()
  await expect(dialog).toHaveCount(0)
  // Nothing follows this status, so the button is gone.
  await expect(status).toHaveCount(0)
  await expect(
    page.getByRole('definition').filter({ hasText: 'Closed' }),
  ).toBeFocused()
  await expect(page.getByRole('definition').first()).toContainText('Closed')
  const last = {
    status: 'closed',
    transitionValues: { reason: 'Shipped', due: '2027-03-09', effort: null },
  }
  expect(state.seen.slice(1)).toMatchObject([last, last])
}

async function overtaken(page: Page) {
  const { state, changeBehind } = await open(page)
  const { dialog, reason, move } = await close(page)
  await reason.fill('Shipped')
  // Back at the present value, so this is no change of this person.
  const effort = dialog.getByRole('textbox', { name: 'Effort (optional)' })
  await effort.fill('100')
  await effort.fill('90')
  changeBehind({ values: { ...state.record.values, effort: 120 } })
  await move.click()
  await expect(dialog.getByRole('alert')).toContainText(
    'Somebody else changed this item',
  )
  // The new value is in the form, and the text of this person is still there.
  await expect(effort).toHaveValue('120')
  await expect(reason).toHaveValue('Shipped')
  changeBehind({ status: 'open' })
  await move.click()
  await expect(dialog.getByRole('alert')).toContainText(
    'This item has another status now',
  )
  // The step no longer exists, so nothing more is sent.
  const sent = state.seen.length
  await move.click()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.seen).toHaveLength(sent)
  const status = button(page, /^Edit Status/)
  await expect(status).toBeFocused()
  await expect(status).toContainText('Open')
  await expect(page.getByRole('alert')).toHaveCount(0)
  // Now it goes through, and only with what this person wrote.
  await close(page)
  await reason.fill('Shipped')
  await move.click()
  await expect(dialog).toHaveCount(0)
  expect(state.seen.at(-1)).toMatchObject({
    status: 'closed',
    transitionValues: { reason: 'Shipped' },
  })
  expect(state.record.values).toMatchObject({ effort: 120 })
}

// A formatted text has a section of its own, and a tag is any word.
async function texts(page: Page) {
  const { state, holdChanges } = await open(page)
  const notes = page.getByRole('region', { name: 'Notes' })
  const edit = button(notes, 'Edit Notes')
  const save = button(notes, 'Save')
  const field = page.getByRole('textbox', { name: 'Notes' })
  const text = 'Finance needs the file **every Friday**.'
  await expect(notes).toContainText('Finance needs the file every Friday.')
  await edit.click()
  await expect(field).toBeFocused(firstPage)
  // The buttons come into view with the editor.
  await expect(save).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Enter')
  await page.keyboard.type('## Who')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Maya')
  // The text stays when another tab is open meanwhile.
  await tab(page, 'Comments').click()
  await tab(page, 'Details').click()
  await expect(field).toContainText('Maya')
  // It does not take the focus a second time.
  await expect(field).not.toBeFocused()
  const answer = holdChanges()
  await save.click()
  await expect(field).toHaveCount(0)
  await expect(
    notes.getByRole('heading', { name: 'Who', level: 4 }),
  ).toBeVisible()
  await expect(notes.getByRole('status', { name: 'Saving' })).toBeVisible()
  await expect(edit).toBeFocused()
  await edit.press('Enter')
  await expect(field).toHaveCount(0)
  answer()
  await settled(page)
  expect(state.record.values.notes).toBe(text + '\n\n## Who\n\nMaya')
  // A refused text keeps its place, and the button goes on with it.
  state.refuse = { status: 500, code: 'internal' }
  await edit.press('Enter')
  await expect(field).toBeFocused()
  await page.keyboard.type(' and Liam')
  await page.keyboard.press('Control+Enter')
  await expect(notes.getByRole('alert')).toBeVisible()
  await expect(notes).toContainText('Maya and Liam')
  await edit.click()
  await expect(field).toContainText('Maya and Liam')
  await field.fill('')
  await save.click()
  await settled(page)
  await expect(notes.getByRole('alert')).toHaveCount(0)
  expect(state.record.values).not.toHaveProperty('notes')
  await expect(button(notes, 'Edit Notes To fill in')).toBeFocused()

  const labels = button(page, /^Edit Labels/)
  const option = page.getByRole('option')
  await labels.click()
  await expect(
    page.getByRole('combobox', { name: 'Add or find a tag' }),
  ).toBeFocused()
  await page.keyboard.type('Mobile')
  await expect(option).toHaveText(['Add “Mobile”'])
  await page.keyboard.press('Enter')
  await expect(option).toHaveText(['Export', 'Mobile'])
  // The field has this word already.
  await page.keyboard.type('Mobile')
  await expect(option).toHaveText(['Mobile'])
  await page.keyboard.press('Escape')
  await settled(page)
  await expect(labels).toContainText('ExportMobile')
  expect(state.record.values.labels).toEqual(['Export', 'Mobile'])

  // The form of a step has the same editors.
  const { dialog, reason, move } = await close(page)
  await reason.fill('Shipped')
  const box = dialog.getByRole('textbox', { name: 'Notes (optional)' })
  await box.click()
  await page.keyboard.type('- Done')
  await dialog.getByRole('combobox', { name: 'Labels (optional)' }).click()
  await option.filter({ hasText: 'Export' }).click()
  await page.keyboard.press('Escape')
  await move.click()
  await expect(dialog).toHaveCount(0)
  expect(state.seen.at(-1)).toMatchObject({
    status: 'closed',
    transitionValues: {
      reason: 'Shipped',
      labels: ['Mobile'],
      notes: '- Done',
    },
  })
}

async function activity(page: Page) {
  const { state } = await open(page)
  await tab(page, 'Activity').click()
  const lines = page
    .getByRole('tabpanel', { name: 'Activity' })
    .getByRole('listitem')
  // Only as far back as both the comments and the history were read.
  await expect(lines).toHaveCount(3)
  await expect(lines.nth(0)).toContainText('Finance needs every column.')
  await expect(lines.nth(1)).toContainText('made 4 changes')
  await expect(lines.nth(2)).toContainText('changed Status')
  const earlier = button(page, 'Show earlier activity')
  await earlier.click()
  await expect(lines).toHaveCount(4)
  await expect(lines.nth(0)).toContainText('changed Due2027-03-05')
  await earlier.click()
  await expect(lines).toHaveCount(6)
  await expect(lines.nth(0)).toContainText('created the item')
  await expect(lines.nth(1)).toContainText('Which columns?')
  await expect(earlier).toHaveCount(0)
  // A comment appears here as well.
  const field = page.getByRole('textbox', { name: 'Comment' })
  await field.click()
  await field.pressSequentially('Done')
  await button(page, 'Post comment').click()
  await expect(lines).toHaveCount(7)
  await expect(lines.nth(6)).toContainText('Done')
  await expect.poll(() => state.keys.length).toBe(1)
}

async function reads(page: Page) {
  const { state } = await serveRecord(page)
  state.unread = true
  await page.goto(recordPath, { waitUntil: 'commit' })
  await expect(heading(page)).toHaveAccessibleName(
    'Couldn’t load this work item',
    firstPage,
  )
  state.unread = false
  await button(page, 'Try again').click()
  await expect(title(page)).toHaveText('Export the plan as a spreadsheet')
  await expect(
    page.getByText('Web', { exact: true }).filter({ visible: true }),
  ).toBeVisible()
  await expect(button(page, /^Edit /)).toHaveCount(0)
  // Neither the composer nor the button that stands there until it is loaded.
  await expect(page.locator('[data-composer-start]')).toHaveCount(0)
  await expect(page.getByRole('textbox')).toHaveCount(0)
  const address = '/open/v1/projects/apollo/records/' + recordId
  for (const gone of [address, address + '/detail-form'])
    await page.route(gone, (route) =>
      route.fulfill({ status: 404, json: { code: 'gone', message: '' } }),
    )
  await page.reload()
  await expect(heading(page)).toHaveAccessibleName('Work item not available')
  await button(page, 'Go to the project').click()
  await expect(heading(page)).toHaveAccessibleName('Apollo')
}

// Somebody else can change a longer text while a person writes it.
async function crossed(page: Page) {
  const { state, changeBehind } = await open(page)
  const notes = page.getByRole('region', { name: 'Notes' })
  const edit = button(notes, 'Edit Notes')
  const field = page.getByRole('textbox', { name: 'Notes' })
  const retry = button(notes, 'Try again')
  const alert = notes.getByRole('alert')
  state.refuse = { status: 500, code: 'internal' }
  await edit.click()
  await expect(field).toBeFocused(firstPage)
  await field.fill('Lost')
  await page.keyboard.press('Control+Enter')
  await expect(alert).toBeVisible()
  // The buttons of a refused text go away with it, but not the focus.
  await button(notes, 'Discard').press('Enter')
  await expect(alert).toHaveCount(0)
  await expect(notes).not.toContainText('Lost')
  await expect(edit).toBeFocused()
  await edit.press('Enter')
  await expect(field).toBeFocused()
  await field.fill('Mine')
  changeBehind({ values: { ...state.record.values, notes: 'Theirs' } })
  await page.keyboard.press('Control+Enter')
  await expect(alert).toContainText('Somebody else changed this item')
  await retry.click()
  await expect(alert).toContainText('Somebody else changed “Notes”')
  expect(state.record.values.notes).toBe('Theirs')
  // Now the person knows it.
  await retry.press('Enter')
  await settled(page)
  await expect(alert).toHaveCount(0)
  await expect(edit).toBeFocused()
  await expect(notes).toContainText('Mine')
  expect(state.record.values.notes).toBe('Mine')

  // The form of a step asks in the same way.
  const { dialog, reason, move } = await close(page)
  const problem = dialog.getByRole('alert')
  const box = dialog.getByRole('textbox', { name: 'Notes (optional)' })
  const effort = dialog.getByRole('textbox', { name: 'Effort (optional)' })
  await reason.fill('Shipped')
  changeBehind({ values: { ...state.record.values, notes: 'Newer' } })
  await move.click()
  await expect(problem).toContainText('Somebody else changed this item')
  // The person sees the newer text before the first letter, so nothing is lost.
  await expect(box).toHaveText('Newer')
  await effort.fill('70')
  await box.click()
  await expect(box).toBeFocused()
  await page.keyboard.press('Control+A')
  await page.keyboard.type('Form')
  changeBehind({
    values: {
      ...state.record.values,
      effort: 60,
      notes: 'Theirs',
      reason: 'Other',
    },
  })
  await move.click()
  await expect(problem).toContainText('Somebody else changed this item')
  // Each text is named, and a number is not a text.
  await move.click()
  await expect(problem).toContainText('Somebody else changed “Reason”')
  await move.click()
  await expect(problem).toContainText('Somebody else changed “Notes”')
  expect(state.record.values.notes).toBe('Theirs')
  // A list without a word is no text.
  await box.click()
  await page.keyboard.press('Control+A')
  await page.keyboard.type('- ')
  await expect(box.getByRole('listitem')).toHaveCount(1)
  await move.click()
  await expect(dialog).toHaveCount(0)
  expect(state.seen.at(-1)).toMatchObject({
    transitionValues: { effort: 70, notes: null, reason: 'Shipped' },
  })
}

async function limits(page: Page) {
  const { state } = await open(page)
  const notes = page.getByRole('region', { name: 'Notes' })
  const edit = button(notes, 'Edit Notes')
  const save = button(notes, 'Save')
  const field = page.getByRole('textbox', { name: 'Notes' })
  await edit.click()
  await expect(field).toBeFocused(firstPage)
  await page.keyboard.insertText('x'.repeat(33_000))
  await expect(save).toBeDisabled()
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await page.keyboard.press('Control+Z')
  await expect(save).toBeEnabled()
  await expect(field).not.toHaveAttribute('aria-invalid')
  await button(notes, 'Cancel').click()
  await expect(edit).toBeFocused()

  state.record.values.labels = Array.from(
    { length: 50 },
    (_, index) => 'Tag ' + String(index + 1),
  )
  await page.reload()
  await button(page, /^Edit Labels/).click(firstPage)
  const full = page.getByText('An item can have up to 50 tags')
  await expect(full).toBeVisible()
  await page.keyboard.type('tag 50')
  await expect(page.getByRole('option')).toHaveText(['Tag 50'])
  await expect(full).toBeVisible()
}

async function roles(page: Page) {
  const { state } = await open(page)
  // Everybody sees who has a role, but this person cannot change it.
  await expect(page.locator('dd', { hasText: 'Maya Patel' })).toBeVisible()
  await expect(button(page, /^Edit Tester/)).toHaveCount(0)
  state.canAssignRoles = true
  await page.reload({ waitUntil: 'commit' })
  await button(page, /^Edit Tester/).click(firstPage)
  await page.getByRole('option', { name: 'Liam Chen' }).click()
  await page.keyboard.press('Escape')
  await expect(button(page, /^Edit Tester/)).toContainText('Liam Chen')
  await settled(page)
  // The server replaces all roles at once.
  expect(state.record.roleAssignments).toEqual({
    lead: ['maya'],
    tester: ['liam'],
  })
}

async function layout(page: Page) {
  const { state } = await open(page)
  await expect(page.getByRole('tab', { name: 'Details' })).toBeVisible()
  state.detailLayout = {
    tabs: [
      {
        id: 'plan',
        name: 'Plan',
        groups: [
          { id: 'why', name: 'Why', fieldIds: ['goal', 'notes'] },
          { id: 'when', name: 'When', fieldIds: ['due', 'effort'] },
        ],
      },
      // The project may call it like another tab.
      {
        id: 'comments',
        name: 'Extra',
        groups: [
          { id: 'more', name: 'More', fieldIds: ['area', 'reviewers'] },
          // The page has nothing for its only field yet.
          { id: 'none', name: 'Parts list', fieldIds: ['parts'] },
        ],
      },
      // Only for views that the page does not have yet.
      { id: 'views', name: 'Views', groups: [] },
    ],
  }
  await page.reload({ waitUntil: 'commit' })
  const plan = page.getByRole('tab', { name: 'Plan' })
  await expect(plan).toHaveAttribute('aria-selected', 'true', firstPage)
  await expect(page.getByRole('tab')).toContainText(['Plan', 'Extra'])
  await expect(page.getByRole('tab', { name: 'Views' })).toHaveCount(0)
  const panel = page.getByRole('tabpanel')
  await expect(panel.getByRole('heading', { level: 3 })).toHaveText([
    'Overview',
    'Why',
    'Notes',
    'When',
  ])
  await expect(button(page, /^Edit Status/)).toBeVisible()
  await expect(button(page, /^Edit Area/)).toHaveCount(0)

  await page.getByRole('tab', { name: 'Extra' }).click()
  await expect(panel.getByRole('heading', { level: 3 })).toHaveText(['More'])
  await expect(button(page, /^Edit Area/)).toContainText('Web')
  await button(page, /^Edit Area/).click()
  await page.getByRole('option', { name: 'App' }).click()
  await settled(page)
  expect(state.record.values.area).toBe('app')
  await expect(button(page, /^Edit Area/)).toContainText('App')
}

export const recordFlows = [
  ['a work item saves its fields one after the other', 'editor', saves],
  ['a value that is cut shows in full', 'editor', cut],
  ['a work item keeps the change of somebody else', 'editor', conflict],
  ['a comment is sent once', 'editor', comments],
  ['the activity shows changes and comments in order', 'editor', activity],
  ['a longer text and tags change in place', 'editor', texts],
  ['a text of somebody else is not replaced unseen', 'editor', crossed],
  ['a longer text and tags have limits', 'editor', limits],
  ['a step asks for what it needs', 'editor', step],
  ['a step keeps the changes of somebody else', 'editor', overtaken],
  ['an administrator gives people a role', 'admin', roles],
  ['an item follows the layout of its project', 'editor', layout],
  ['a viewer reads a work item', 'viewer', reads],
] as const
