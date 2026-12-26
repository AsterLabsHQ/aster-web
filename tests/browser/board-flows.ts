import { expect, type Locator, type Page } from '@playwright/test'
import { serveCreating } from './creates'
import { rowsInAll, serveList } from './record-list'
import { record } from './records'

const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const story = (number: number) => 'Story number ' + String(number)
const board = (page: Page) =>
  page.getByRole('group', { name: 'Work item board', exact: true })
const column = (page: Page, name: string, count: number) =>
  board(page).getByRole('listbox', {
    name: name + ' ' + String(count),
    exact: true,
  })
const card = (scope: Page | Locator, title: string) =>
  scope.getByRole('option').filter({ hasText: new RegExp(title + '(?!\\d)') })
const table = (page: Page) => page.getByRole('grid', { name: 'Work items' })
const row = (page: Page, name: string) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name, exact: true }) })
const address = '/s/design/p/apollo/m/story'
const doing = rowsInAll / 3
const open = rowsInAll - doing

type Server = Awaited<ReturnType<typeof serveList>>
async function show(
  page: Page,
  {
    role,
    prepare,
    counts: [first, second] = [open, doing],
  }: {
    role?: string
    prepare?: (server: Server) => void
    counts?: readonly [number, number]
  } = {},
) {
  await page.setViewportSize({ width: 1600, height: 900 })
  const server = await serveList(page, role)
  prepare?.(server)
  await page.goto(address, { waitUntil: 'commit' })
  await page
    .getByRole('tab', { name: 'Board', exact: true })
    .click({ timeout: 20_000 })
  await expect(column(page, 'Open', first)).toBeVisible()
  await expect(column(page, 'In progress', second)).toBeVisible()
  return server
}

// Chooses where the active card goes in the menu that M opens.
async function send(page: Page, title: string, to: string) {
  const target = card(board(page), title)
  await target.click({ modifiers: ['Control'] })
  await expect(target).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Escape')
  await page.keyboard.press('m')
  await page.getByRole('menuitem', { name: to, exact: true }).click()
}

async function columns(page: Page) {
  const { state } = await show(page)
  // One question for the counts, and one window for each column with items.
  expect(state.groupings).toHaveLength(1)
  expect(state.groupings[0]).toEqual({
    query: {
      typeIds: ['story'],
      fieldSorts: [{ property: 'manual', direction: 'asc' }],
    },
    groupBy: { property: 'status' },
  })
  await expect(column(page, 'In progress', doing)).toBeVisible()
  await expect(button(page, 'Collapse Closed 0')).toBeVisible()
  const windows = () =>
    state.questions.filter(({ filter }) => filter?.property === 'status')
  await expect(card(page, story(1))).toBeVisible()
  expect(
    windows().map(({ filter, offset }) => [filter?.value, offset]),
  ).toEqual([
    [['open'], 0],
    [['doing'], 0],
  ])
  // The far end of a long column comes when somebody goes there.
  await card(page, story(2)).click({ modifiers: ['Control'] })
  await page.keyboard.press('Escape')
  await page.keyboard.press('End')
  await expect(card(page, story(rowsInAll))).toBeVisible()
  expect(windows().map(({ offset }) => offset)).toContain(100)
  expect(state.groupings).toHaveLength(1)
  // A card opens beside the board.
  await card(page, story(rowsInAll)).click()
  await expect(
    page.getByRole('dialog', { name: new RegExp(story(rowsInAll)) }),
  ).toBeVisible()
}

async function moves(page: Page) {
  const { state } = await show(page)
  await send(page, story(2), 'In progress')
  await expect(column(page, 'In progress', doing + 1)).toContainText(story(2))
  await expect(column(page, 'Open', open - 1)).toBeVisible()
  // The change of status and its place are one command.
  const [batch] = state.batches
  expect(batch).toEqual([
    { id: state.rows[0]?.id, revision: '1'.padStart(64, '0'), status: 'doing' },
  ])
  expect(state.changes).toEqual([])
  expect(state.ranks).toEqual([])

  // Its own place in the column, by keyboard.
  await card(page, story(2)).click({ modifiers: ['Control'] })
  await page.keyboard.press('Escape')
  await page.keyboard.press('Alt+ArrowDown')
  await expect.poll(() => state.ranks).toHaveLength(1)
  const [rank] = state.ranks
  expect(rank?.recordIds).toEqual([batch?.[0]?.id])
  await expect(
    column(page, 'In progress', doing + 1)
      .getByRole('option')
      .first(),
  ).toContainText(story(1))

  // The workflow does not lead from open to closed, and the menu says so.
  await card(page, story(3)).click({ modifiers: ['Control'] })
  await page.keyboard.press('Escape')
  await page.keyboard.press('m')
  const closed = page.getByRole('menuitem', { name: /^Closed/ })
  await expect(closed).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Escape')
}

async function drags(page: Page) {
  const { state } = await show(page)
  const from = await card(page, story(2)).boundingBox()
  const over = await card(page, story(1)).boundingBox()
  const refused = await board(page)
    .getByText('Closed', { exact: true })
    .boundingBox()
  if (!from || !over || !refused) throw Error('BOARD_PLACES')
  await page.mouse.move(from.x + 60, from.y + 20)
  await page.mouse.down()
  await page.mouse.move(refused.x + 40, refused.y + 120, { steps: 8 })
  await expect(board(page).locator('[data-forbidden]')).toHaveCount(1)
  await page.mouse.move(over.x + 60, over.y + over.height - 6, { steps: 8 })
  await page.mouse.up()
  const target = column(page, 'In progress', doing + 1)
  await expect(target.getByRole('option').nth(1)).toContainText(story(2))
  await expect(board(page).locator('[data-forbidden]')).toHaveCount(0)
  await expect.poll(() => state.batches).toHaveLength(1)
  // It stands behind the card where it was dropped.
  const order = state.rows.filter(({ status }) => status === 'doing')
  expect(order.slice(0, 3).map(({ title }) => title)).toEqual([
    story(1),
    story(2),
    story(4),
  ])
}

async function refuses(page: Page) {
  const { state } = await show(page)
  state.beforeSave = () => {
    const second = state.rows[1]
    if (second) state.blocked.add(second.id)
  }
  await send(page, story(2), 'In progress')
  await expect(page.getByText(/don’t have permission/).first()).toBeVisible()
  await expect(column(page, 'Open', open)).toContainText(story(2))
  await expect(column(page, 'In progress', doing)).toBeVisible()
  expect(state.batches).toEqual([])
  // Somebody took the neighbor away. The order is read again.
  state.beforeSave = () => {
    for (const { id } of [state.rows[3], state.rows[6]].flatMap(
      (one) => one ?? [],
    ))
      state.hidden.add(id)
  }
  await card(page, story(1)).click({ modifiers: ['Control'] })
  await page.keyboard.press('Escape')
  await page.keyboard.press('Alt+ArrowDown')
  await expect(
    page.getByText(/position is no longer available/).first(),
  ).toBeVisible()
  await expect(
    column(page, 'In progress', doing).getByRole('option').first(),
  ).toContainText(story(1))
}

async function asksForm(page: Page) {
  const { state } = await show(page, {
    prepare: ({ item }) => {
      item.record.status = 'doing'
    },
    counts: [open - 1, doing + 1],
  })
  await send(page, record.title, 'Closed')
  const dialog = page.getByRole('dialog', { name: 'Close the story' })
  await button(dialog, 'Cancel').click()
  await expect(dialog).toHaveCount(0)
  expect(state.batches).toEqual([])
  await send(page, record.title, 'Closed')
  await dialog.getByRole('textbox', { name: 'Reason' }).fill('It is done')
  await button(dialog, 'Move').click()
  await expect(column(page, 'Closed', 1)).toContainText(record.title)
  expect(state.rows.find(({ id }) => id === record.id)?.values.reason).toBe(
    'It is done',
  )
}

async function archives(page: Page) {
  const { state } = await show(page, {
    prepare: ({ state }) => {
      const [first] = state.rows
      if (first) state.archiving.add(first.id)
    },
  })
  await send(page, story(1), 'Closed')
  const question = page.getByRole('alertdialog', { name: 'Move and archive?' })
  await button(question, 'Cancel').click()
  await expect(question).toHaveCount(0)
  expect(state.previews).toEqual([])
  await send(page, story(1), 'Closed')
  await button(question, 'Move and archive').click()
  await expect(column(page, 'In progress', doing - 1)).toBeVisible()
  await expect(card(page, story(1))).toHaveCount(0)
  await expect(button(page, 'Collapse Closed 0')).toBeVisible()
}

async function groups(page: Page) {
  await page.setViewportSize({ width: 1600, height: 900 })
  const { state } = await serveList(page)
  await page.goto(address, { waitUntil: 'commit' })
  await expect(row(page, story(1))).toBeVisible({ timeout: 20_000 })
  await button(page, 'Group').click()
  await page.getByRole('option', { name: 'Area' }).click()
  await page.keyboard.press('Escape')
  const head = (name: RegExp) => table(page).getByRole('row', { name })
  const web = head(/^Web/)
  const fold = web.getByRole('button')
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  await expect(web).toContainText('120')
  expect(state.groupings.at(-1)?.groupBy).toEqual({ fieldId: 'area' })
  await expect(row(page, story(1))).toBeVisible()
  await expect(row(page, story(2))).toHaveCount(0)
  // A closed group leaves the rows of the next one.
  await fold.click()
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  await expect(row(page, story(1))).toHaveCount(0)
  await expect(row(page, story(2))).toBeVisible()
  await fold.click()
  await expect(row(page, story(1))).toBeVisible()

  // An edit takes the item to its new group.
  const index = await table(page)
    .getByRole('columnheader', { name: 'Area', exact: true })
    .getAttribute('aria-colindex')
  await row(page, story(1))
    .locator(`[aria-colindex="${String(index)}"]`)
    .dblclick()
  await page.getByRole('option', { name: 'App' }).click()
  await expect(web).toContainText('119')
  await expect(row(page, story(1))).toHaveCount(0)
  expect(state.changes.at(-1)?.values).toEqual({ area: 'app' })
}

async function orders(page: Page) {
  await page.setViewportSize({ width: 1600, height: 900 })
  const { state } = await serveList(page)
  await page.goto(address, { waitUntil: 'commit' })
  await expect(row(page, story(1))).toBeVisible({ timeout: 20_000 })
  const titles = () => table(page).getByRole('rowheader')
  const [first, second, third] = state.rows
  await button(page, 'Move ' + story(1)).click()
  await page.getByRole('menuitem', { name: 'Move down' }).click()
  await expect(titles().first()).toHaveText(story(2))
  await expect(titles().nth(1)).toHaveText(story(1))
  expect(state.ranks).toEqual([
    { recordIds: [first?.id], placement: { afterId: second?.id } },
  ])
  // By mouse, to the third place.
  const grip = await button(page, 'Move ' + story(2)).boundingBox()
  const under = await row(page, story(3)).boundingBox()
  if (!grip || !under) throw Error('LIST_PLACES')
  await page.mouse.move(grip.x + 8, grip.y + 8)
  await page.mouse.down()
  await page.mouse.move(grip.x + 8, under.y + under.height - 6, { steps: 8 })
  await page.mouse.up()
  await expect(titles().nth(2)).toHaveText(story(2))
  expect(state.ranks.at(-1)).toEqual({
    recordIds: [second?.id],
    placement: { afterId: third?.id },
  })
  // A sort decides the places, so nobody moves a row by hand.
  await button(table(page), 'Title').click()
  await expect(button(page, 'Move ' + story(1))).toHaveAttribute(
    'aria-disabled',
    'true',
  )
}

async function crosses(page: Page) {
  // Few enough that both lanes fit on the screen.
  const { state } = await show(page, {
    counts: [8, 4],
    prepare: ({ state }) => {
      state.rows = state.rows.slice(0, 12)
    },
  })
  await button(page, 'Board settings').click()
  await page.getByRole('menuitemradio', { name: 'Area' }).click()
  const lane = (name: string) =>
    board(page).getByRole('group', { name: new RegExp('^' + name + ' \\d') })
  const cell = (column: string, name: string) =>
    board(page).getByRole('listbox', {
      name: new RegExp('^' + column + ' ' + name + ' '),
    })
  await expect(card(cell('Open', 'App'), story(2))).toBeVisible()
  await expect(lane('Web')).toBeVisible()
  async function pull(title: string, column: string, name: string) {
    const from = await card(board(page), title).boundingBox()
    const to = await cell(column, name).boundingBox()
    if (!from || !to) throw Error('BOARD_PLACE')
    await page.mouse.move(from.x + 40, from.y + 40)
    await page.mouse.down()
    await page.mouse.move(to.x + 60, to.y + 40, { steps: 12 })
    await page.mouse.up()
  }
  // The column and the lane change in one request.
  await pull(story(2), 'In progress', 'Web')
  await expect(card(cell('In progress', 'Web'), story(2))).toBeVisible()
  await expect.poll(() => state.changes).toHaveLength(1)
  expect(state.changes[0]).toMatchObject({
    status: 'doing',
    values: { area: 'web' },
  })
  expect([state.batches, state.ranks]).toEqual([[], []])
  // A new item takes the value of its lane.
  await serveCreating(page)
  await button(lane('Web'), /^New item in Web/).click()
  await expect(
    page
      .getByRole('dialog', { name: 'New Story' })
      .getByRole('combobox', { name: /^Area/ }),
  ).toHaveText('Web', { timeout: 20_000 })
}

async function reads(page: Page) {
  const { state } = await show(page, { role: 'viewer' })
  await card(page, story(2)).click({ modifiers: ['Control'] })
  await page.keyboard.press('Escape')
  await page.keyboard.press('m')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(button(page, 'New item')).toHaveCount(0)
  await page.getByRole('tab', { name: 'Table', exact: true }).click()
  await expect(row(page, story(1))).toBeVisible()
  await expect(button(page, /^Move Story/)).toHaveCount(0)
  expect([state.batches, state.ranks, state.changes]).toEqual([[], [], []])
}

async function adds(page: Page) {
  const { state } = await show(page)
  await serveCreating(page)
  // The server puts a new item into the first status, so no column offers one.
  await expect(board(page).getByText('New item')).toHaveCount(0)
  await button(page, 'Group').click()
  await page.getByRole('option', { name: 'Urgent' }).click()
  await page.keyboard.press('Escape')
  await expect(column(page, 'Yes', 1)).toContainText(record.title)
  await expect(column(page, 'No value', rowsInAll - 1)).toBeVisible()
  expect(state.groupings.at(-1)?.groupBy).toEqual({ fieldId: 'urgent' })
  const dialog = page.getByRole('dialog', { name: 'New Story' })
  const urgent = dialog.getByRole('combobox', { name: /^Urgent/ })
  await button(board(page), 'New item in Yes').click()
  await expect(urgent).toHaveText('Yes', { timeout: 20_000 })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Ask the bank')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  // The text stays for the next try, and the value is the one of the new column.
  await button(board(page), 'New item in No').click()
  await expect(urgent).toHaveText('No')
  await expect(dialog.getByRole('textbox', { name: 'Title' })).toHaveValue(
    'Ask the bank',
  )
}

export const boardFlows = [
  ['a board reads its columns in windows', 'editor', columns],
  ['a card moves by keyboard and keeps its place', 'editor', moves],
  ['a card is dragged between its neighbors', 'editor', drags],
  ['a refused card goes back', 'editor', refuses],
  ['a card asks for the form of its step', 'editor', asksForm],
  ['a move that archives asks first', 'editor', archives],
  ['a column starts a new item with its value', 'editor', adds],
  ['a grouped table folds and moves an edited item', 'editor', groups],
  ['rows are put in order by hand', 'editor', orders],
  ['a card goes to another column and lane at once', 'editor', crosses],
  ['a viewer reads a board', 'viewer', reads],
] as const
