import { expect, type Locator, type Page } from '@playwright/test'
import { serveCreating } from './creates'
import { record, recordId } from './records'
import { rowsInAll, serveList } from './record-list'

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
    offset: 0,
    limit: 100,
    includeTotal: true,
  })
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
  // The formula has no order on the server.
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
  expect(state.changes[0]).toEqual({
    revision: '1'.padStart(64, '0'),
    values: { effort: 7.5 },
  })
  // Somebody else was faster. The page shows what they left.
  const [stale] = state.rows
  if (!stale) throw Error('LIST_EMPTY')
  stale.revision = '9'.padStart(64, '0')
  stale.values = { ...stale.values, effort: 40 }
  await effort.dblclick()
  await field.fill('8')
  await field.press('Enter')
  await expect(effort).toHaveText('40')
  await expect(page.getByText(/Somebody else/).first()).toBeVisible()
  expect(state.changes).toHaveLength(2)

  // Nobody may change the third item, and a cell of one line would lose the breaks of the
  // text in the second one.
  for (const [name, column] of [
    [story(3), 'Effort'],
    [story(2), 'Goal'],
  ] as const) {
    await (await cell(page, name, column)).dblclick()
    await expect(field).toHaveCount(0)
  }
}

// Several items change with one request, or none of them does.
async function together(page: Page) {
  const { state } = await open(page)
  const check = (name: string) =>
    row(page, name).getByRole('checkbox', { name: /^Select/ })
  await check(story(1)).click()
  await check(story(4)).click()
  const bar = page.getByRole('toolbar', { name: 'Bulk actions' })
  await button(bar, 'Mark done').click()
  await expect(row(page, story(1))).toContainText('Closed')
  await expect(row(page, story(4))).toContainText('Closed')
  await expect(check(story(1))).not.toBeChecked()
  expect(
    state.batches.map((batch) => batch.map(({ status }) => status)),
  ).toEqual([['closed', 'closed']])
  // The workflow does not lead there from the status of the second one.
  await check(story(7)).click()
  await check(story(2)).click()
  await button(bar, 'Mark done').click()
  await expect(
    page.getByText('The workflow doesn’t allow this status for').first(),
  ).toBeVisible()
  await expect(check(story(7))).toBeChecked()
  await expect(row(page, story(7))).toContainText('In progress')
  expect(state.batches).toHaveLength(1)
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
  ['a list saves a cell', 'editor', edits],
  ['a list changes several items together', 'editor', together],
  ['a list opens an item beside it', 'editor', opens],
  ['a list goes on after a failure', 'editor', fails],
  ['a list makes a new item', 'editor', makes],
  ['a viewer reads a list', 'viewer', reads],
] as const
