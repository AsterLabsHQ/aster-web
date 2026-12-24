import { expect, type Locator, type Page } from '@playwright/test'
import { record, recordId } from './records'
import { rowsInAll, serveList } from './record-list'

const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const table = (page: Page) => page.getByRole('grid', { name: 'Work items' })
const row = (page: Page, name: string) =>
  table(page).getByRole('row').filter({ hasText: name })
const cell = (page: Page, name: string, column: number) =>
  row(page, name).getByRole('gridcell').nth(column)
const address = '/s/design/p/apollo/m/story'

async function open(page: Page, role?: string) {
  const server = await serveList(page, role)
  await page.goto(address, { waitUntil: 'commit' })
  await expect(row(page, 'Story number 1')).toHaveCount(1, { timeout: 20_000 })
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
  await expect(row(page, 'STORY-1000')).toHaveCount(1)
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
  await expect(row(page, 'Story number 240')).toHaveCount(1)
  expect(state.questions.map(({ offset }) => offset)).toContain(200)
}

async function asks(page: Page) {
  const { state, holdAnswers } = await open(page)
  const last = () => state.questions.at(-1)
  // The rows from before stay until the answer is here.
  const answer = holdAnswers()
  await page.getByRole('searchbox').fill('number 24')
  await expect.poll(() => last()?.search).toBe('number 24')
  await expect(row(page, 'STORY-1000')).toHaveCount(1)
  answer()
  await expect(row(page, 'STORY-1000')).toHaveCount(0)
  await expect(table(page)).toHaveAttribute('aria-rowcount', '3')
  await page.getByRole('searchbox').fill('nothing like this')
  await expect(page.getByText('No work items match')).toBeVisible()
  await page.getByRole('searchbox').fill('')
  await expect(row(page, 'STORY-1000')).toHaveCount(1)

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
  const panel = page.getByRole('dialog', { name: 'Filter' })
  await button(panel, 'Add condition').click()
  await page.getByRole('option', { name: 'Area' }).click()
  await panel.getByRole('combobox').last().click()
  await page.getByRole('option', { name: 'App' }).click()
  await expect
    .poll(() => last()?.filter)
    .toEqual({ fieldId: 'area', operator: 'any_of', value: ['app'] })
  await expect(table(page)).toHaveAttribute('aria-rowcount', '121')
}

async function edits(page: Page) {
  const { state } = await open(page)
  const first = 'STORY-1000'
  await cell(page, first, 3).dblclick()
  const field = table(page).getByRole('textbox')
  await field.fill('7.5')
  await field.press('Enter')
  await expect(cell(page, first, 3)).toHaveText('7.5')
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
  await cell(page, first, 3).dblclick()
  await field.fill('8')
  await field.press('Enter')
  await expect(cell(page, first, 3)).toHaveText('40')
  await expect(page.getByText(/Somebody else/).first()).toBeVisible()
  expect(state.changes).toHaveLength(2)
}

// Several items change with one request, or none of them does.
async function together(page: Page) {
  const { state } = await open(page)
  const check = (name: string) =>
    row(page, name).getByRole('checkbox', { name: /^Select/ })
  await check('STORY-1000').click()
  await check('STORY-1003').click()
  const bar = page.getByRole('toolbar', { name: 'Bulk actions' })
  await button(bar, 'Mark done').click()
  await expect(row(page, 'STORY-1000')).toContainText('Closed')
  await expect(row(page, 'STORY-1003')).toContainText('Closed')
  await expect(check('STORY-1000')).not.toBeChecked()
  expect(
    state.batches.map((batch) => batch.map(({ status }) => status)),
  ).toEqual([['closed', 'closed']])
  // The workflow does not lead there from the status of the second one.
  await check('STORY-1006').click()
  await check('STORY-1001').click()
  await button(bar, 'Mark done').click()
  await expect(
    page.getByText('The workflow doesn’t allow this status for').first(),
  ).toBeVisible()
  await expect(check('STORY-1006')).toBeChecked()
  await expect(row(page, 'STORY-1006')).toContainText('In progress')
  expect(state.batches).toHaveLength(1)
}

// The drawer shows the item of the address, and what it saves is in the list.
async function opens(page: Page) {
  const { item } = await open(page)
  await button(table(page), record.title).click()
  await expect(page).toHaveURL(address + '?record=' + recordId)
  const drawer = page.getByRole('dialog', { name: 'STORY-42 ' + record.title })
  await expect(button(drawer, /^Edit Status/)).toContainText('Open')
  await button(drawer, /^Edit Status/).click()
  await page.getByRole('option', { name: 'In progress' }).click()
  await expect(row(page, 'STORY-42')).toContainText('In progress')
  expect(item.record.status).toBe('doing')
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(page).toHaveURL(address)
  await expect(table(page)).toBeFocused()
  await page.goBack()
  await expect(drawer).toBeVisible()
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
  await expect(row(page, 'STORY-1000')).toHaveCount(1)
}

async function reads(page: Page) {
  const { state } = await open(page, 'viewer')
  await cell(page, 'STORY-1000', 3).dblclick()
  await expect(table(page).getByRole('textbox')).toHaveCount(0)
  expect(state.changes).toEqual([])
}

export const listFlows = [
  ['a list opens at any place', 'editor', scrolls],
  ['a list asks for what the query says', 'editor', asks],
  ['a list saves a cell', 'editor', edits],
  ['a list changes several items together', 'editor', together],
  ['a list opens an item beside it', 'editor', opens],
  ['a list goes on after a failure', 'editor', fails],
  ['a viewer reads a list', 'viewer', reads],
] as const
