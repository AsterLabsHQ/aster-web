import { expect, type Locator, type Page } from '@playwright/test'
import { serveViews } from './saved-views'

const project = '/s/design/p/apollo'
const modulePath = project + '/m/story'
const viewPath = project + '/v/doing'
const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const table = (page: Page) => page.getByRole('grid', { name: 'Work items' })
const selected = (page: Page, name: string | RegExp) =>
  page.getByRole('tab', { name, selected: true })
const dirty = (page: Page) => page.getByText('Unsaved changes', { exact: true })
async function open(page: Page, path = viewPath) {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto(path, { waitUntil: 'commit' })
  await expect(table(page)).toBeVisible({ timeout: 20_000 })
}
async function count(page: Page, total: number) {
  await expect(table(page)).toHaveAttribute('aria-rowcount', String(total + 1))
}
async function action(page: Page, name: string) {
  await button(page, 'View actions').click()
  await page.getByRole('menuitem', { name, exact: true }).click()
}
async function nameView(page: Page, name: string, shared?: boolean) {
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'View name' }).fill(name)
  if (shared === true)
    await dialog.getByRole('radio', { name: 'Everyone in the project' }).click()
  if (shared === false)
    await expect(dialog.getByRole('radio', { name: 'Only me' })).toBeChecked()
  await button(dialog, 'Save').click()
  await expect(dialog).toBeHidden()
}
async function confirmSave(page: Page) {
  await button(page, 'Save').click()
  const confirmation = page.getByRole('alertdialog')
  await expect(confirmation).toContainText(
    'Everyone who uses this view will see your changes.',
  )
  await button(confirmation, 'Save').click()
  await expect(confirmation).toBeHidden()
}
async function groupBy(page: Page, field: string) {
  await button(page, 'Group').click()
  await page.getByRole('option', { name: field, exact: true }).click()
  await page.keyboard.press('Escape')
}
async function edits(page: Page) {
  const { state, edits, initial, reads } = await serveViews(page)
  await open(page)
  await expect(selected(page, 'In progress')).toBeVisible()
  const views = page.getByRole('tablist', { name: 'Views' }).getByRole('tab')
  await expect(views).toHaveCount(3)
  await expect(views.nth(0)).toHaveAccessibleName('All')
  await expect(views.nth(1)).toHaveAccessibleName('In progress')
  await expect(views.nth(2)).toHaveAccessibleName(/My list.*Only me/)
  await count(page, 80)
  expect(state.questions.at(-1)?.viewId).toBe('doing')
  expect(state.questions.at(-1)?.filter).toBeUndefined()
  const remove = button(page, /^Remove Status/)
  await remove.click()
  await count(page, 240)
  expect(state.questions.at(-1)?.viewId).toBeUndefined()
  await expect(dirty(page)).toBeVisible()
  await button(page, 'Reset').click()
  await count(page, 80)
  expect(edits).toEqual([])
  await remove.click()
  await count(page, 240)
  await button(table(page), 'Title').click()
  const fieldSorts = [{ property: 'title', direction: 'asc' }]
  await expect
    .poll(() => state.questions.at(-1)?.fieldSorts)
    .toEqual(fieldSorts)
  await confirmSave(page)
  await expect(dirty(page)).toBeHidden()
  expect(edits).toHaveLength(1)
  expect(edits[0]).toMatchObject({
    revision: initial.revision,
    replaceCriteria: true,
    fieldSorts,
  })
  expect(edits[0]?.filter).toBeUndefined()
  expect(reads.filter((entry) => entry === 'list')).toHaveLength(2)
  await page.reload()
  await count(page, 240)
  await expect(
    table(page).getByRole('columnheader', { name: 'Title' }),
  ).toHaveAttribute('aria-sort', 'ascending')
}
async function creates(page: Page) {
  const { creates } = await serveViews(page)
  await open(page, modulePath)
  await button(table(page), 'Title').click()
  // Closing the dialog keeps what the person set up.
  await button(page, 'Save as view').click()
  await button(page.getByRole('dialog'), 'Cancel').click()
  await expect(
    table(page).getByRole('columnheader', { name: 'Title' }),
  ).toHaveAttribute('aria-sort', 'ascending')
  await button(page, 'Save as view').click()
  await nameView(page, 'To read', false)
  await expect(page).toHaveURL(project + '/v/new-1')
  await expect(selected(page, /To read.*Only me/)).toBeVisible()
  expect(creates[0]).toMatchObject({
    name: 'To read',
    visibility: 'private',
    typeId: 'story',
    fieldSorts: [{ property: 'title', direction: 'asc' }],
  })
  await button(table(page), 'Title').click()
  await button(page, 'Save as new view').click()
  await nameView(page, 'Team review', true)
  await expect(page).toHaveURL(project + '/v/new-2')
  await expect(selected(page, 'Team review')).toBeVisible()
  expect(creates[1]).toMatchObject({
    visibility: 'shared',
    fieldSorts: [{ property: 'title', direction: 'desc' }],
  })
  await button(page, 'New view').click()
  await nameView(page, 'Another list', false)
  await expect(page).toHaveURL(project + '/v/new-3')
}
async function conflicts(page: Page) {
  const server = await serveViews(page)
  await open(page)
  await button(page, /^Remove Status/).click()
  await count(page, 240)
  server.competingSave()
  server.state.detailUnavailable = true
  await confirmSave(page)
  await expect(page.getByText('Someone else changed this view.')).toBeVisible()
  await button(page, 'Open latest version').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(button(page, 'Save as new view')).toBeEnabled()
  await count(page, 240)
  server.state.detailUnavailable = false
  await button(page, 'Open latest version').click()
  await expect(selected(page, 'Latest plan')).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveValue('number 2')
  await count(page, 52)
  expect(server.edits).toHaveLength(1)
  expect(server.edits[0]?.revision).toBe(server.initial.revision)
}
async function quick(page: Page) {
  const { state, edits } = await serveViews(page)
  await open(page, viewPath + '?quickFilterIds=app')
  const chip = button(page, 'App only')
  await expect(chip).toHaveAttribute('aria-pressed', 'true')
  await count(page, 40)
  expect(state.questions.at(-1)).toMatchObject({
    viewId: 'doing',
    quickFilterIds: ['app'],
  })
  await chip.click()
  await expect(page).toHaveURL(viewPath)
  await count(page, 80)
  await page.goBack()
  await count(page, 40)
  await expect(dirty(page)).toBeHidden()
  await button(page, /^Remove Status/).click()
  await count(page, 120)
  const last = state.questions.at(-1)
  expect(last?.viewId).toBeUndefined()
  expect(last?.filter).toEqual({
    fieldId: 'area',
    operator: 'any_of',
    value: ['app'],
  })
  await button(page, 'Reset').click()
  await count(page, 40)
  await chip.click()
  await button(page, 'Quick filters').click()
  const dialog = page.getByRole('dialog', { name: 'Quick filters' })
  const names = dialog.getByRole('textbox', { name: 'Quick filter name' })
  await names.first().fill('On the app')
  await button(dialog, 'Turn current filter into a quick filter').click()
  await names.last().fill('Underway')
  await button(dialog, 'Done').click()
  await count(page, 240)
  await confirmSave(page)
  expect(edits[0]?.quickFilters?.map(({ name }) => name)).toEqual([
    'On the app',
    'Underway',
  ])
  expect(edits[0]?.filter).toBeUndefined()
  await button(page, 'Underway').click()
  await button(page, 'On the app').click()
  await count(page, 40)
  expect(state.questions.at(-1)?.quickFilterIds).toHaveLength(2)
  await button(page, 'Quick filters').click()
  await button(dialog, 'Remove “Underway”').click()
  await button(dialog, 'Remove “On the app”').click()
  await button(dialog, 'Done').click()
  await expect(page).toHaveURL(viewPath)
  await confirmSave(page)
  expect(edits[1]?.quickFilters).toEqual([])
  await count(page, 240)
}
async function manages(page: Page) {
  const { deleted, creates, edits } = await serveViews(page)
  await open(page)
  await action(page, 'Rename')
  await nameView(page, 'Current work')
  await expect(selected(page, 'Current work')).toBeVisible()
  expect(edits[0]?.replaceCriteria).toBeUndefined()
  await count(page, 80)
  await action(page, 'Copy')
  await nameView(page, 'Personal copy', false)
  await expect(selected(page, /Personal copy/)).toBeVisible()
  expect(creates[0]?.filter).toEqual({
    property: 'status',
    operator: 'any_of',
    value: ['doing'],
  })
  await action(page, 'Delete')
  const confirmation = page.getByRole('alertdialog', {
    name: 'Delete “Personal copy”?',
  })
  await expect(confirmation).toBeVisible()
  expect(deleted).toEqual([])
  await button(confirmation, 'Delete').click()
  await expect(page).toHaveURL(modulePath)
  await count(page, 240)
  expect(deleted).toEqual(['new-1'])
  await expect(page.getByRole('tab', { name: /Personal copy/ })).toHaveCount(0)
}
async function defaults(page: Page) {
  const { state, deleted } = await serveViews(page)
  state.defaultViewId = 'doing'
  await open(page, modulePath)
  await expect(page).toHaveURL(viewPath)
  await count(page, 80)
  await action(page, 'Delete')
  const message = page.getByRole('dialog', { name: 'Default view' })
  await expect(message).toContainText('Choose another default view')
  await button(message, 'Close').click()
  expect(deleted).toEqual([])
  await page.getByRole('tab', { name: 'All', exact: true }).click()
  await expect(page).toHaveURL(modulePath + '?all=1')
  await count(page, 240)
  state.views.delete('doing')
  await page.goto(viewPath)
  await expect(page.getByText('This view isn’t available')).toBeVisible()
  await button(page, 'Open All').click()
  await count(page, 240)
  await open(page, modulePath)
  await expect(selected(page, 'All')).toBeVisible()
  await count(page, 240)
}
async function reads(page: Page) {
  const { state, initial, edits } = await serveViews(page, 'viewer')
  state.views.set('fixed', {
    ...initial,
    id: 'fixed',
    name: 'Handpicked',
    scope: 'fixed',
    membershipRevision: 'f'.repeat(64),
    canAddFixedMembers: false,
  })
  state.fixedMembers.set(
    'fixed',
    new Set(state.rows.slice(0, 4).map(({ id }) => id)),
  )
  await open(page)
  await action(page, 'Copy')
  await expect(
    page.getByRole('radio', { name: 'Everyone in the project' }),
  ).toHaveCount(0)
  await button(page.getByRole('dialog'), 'Cancel').click()
  await button(page, 'View actions').click()
  await expect(page.getByRole('menuitem', { name: 'Copy' })).toBeVisible()
  await expect(
    page.getByRole('menuitem', { name: /Rename|Delete/ }),
  ).toHaveCount(0)
  await page.keyboard.press('Escape')
  await button(table(page), 'Title').click()
  await expect(dirty(page)).toBeVisible()
  await expect(button(page, 'Save')).toHaveCount(0)
  await expect(button(page, 'Quick filters')).toHaveCount(0)
  await expect(button(page, 'Save as new view')).toBeEnabled()
  await open(page, project + '/v/fixed')
  await expect(selected(page, 'Handpicked')).toBeVisible()
  await count(page, 2)
  expect(state.questions.at(-1)?.viewId).toBe('fixed')
  await expect(button(page, 'View actions')).toHaveCount(0)
  expect(edits).toEqual([])
}
async function layout(page: Page) {
  const { edits } = await serveViews(page)
  await page.goto(project + '/v/tasks')
  await expect(selected(page, 'Gantt')).toBeVisible({ timeout: 20_000 })
  await page.getByRole('tab', { name: 'Table' }).click()
  await expect(dirty(page)).toBeVisible()
  await button(page, 'Reset').click()
  await expect(selected(page, 'Gantt')).toBeVisible()
  await page.getByRole('tab', { name: 'Table' }).click()
  await confirmSave(page)
  expect(edits[0]?.schedule?.layout).toBe('table')
  expect(edits[0]?.replaceCriteria).toBeUndefined()
  await page.reload()
  await expect(selected(page, 'Table')).toBeVisible()
}
async function looks(page: Page) {
  const { state, edits } = await serveViews(page)
  await page.goto(project + '/v/tasks')
  await expect(selected(page, 'Gantt')).toBeVisible({ timeout: 20_000 })
  const scale = page.getByRole('slider', { name: 'Time scale' })
  await expect(scale).toHaveAttribute('aria-valuetext', 'Day')
  await button(page, 'Zoom out').click()
  await button(page, 'Color').click()
  await page.getByRole('menuitemradio', { name: 'Status' }).click()
  await confirmSave(page)
  await expect(dirty(page)).toBeHidden()
  expect(edits[0]?.schedule).toMatchObject({
    layout: 'gantt',
    zoom: 'week',
    colorBy: { property: 'status' },
  })
  expect(edits[0]?.replaceCriteria).toBeUndefined()
  await page.reload()
  await expect(scale).toHaveAttribute('aria-valuetext', 'Week')
  await expect(button(page, 'Color: Status')).toBeVisible()
  // A group is part of what the view asks the server for.
  await page.getByRole('tab', { name: 'Table' }).click()
  await groupBy(page, 'Assignee')
  await confirmSave(page)
  await expect(dirty(page)).toBeHidden()
  expect(edits[1]).toMatchObject({
    replaceCriteria: true,
    groupBy: { property: 'assignee' },
    schedule: { layout: 'table', zoom: 'week' },
  })
  await page.reload()
  await expect(button(page, 'Group 1 level')).toBeVisible()
  await expect
    .poll(() => state.groupings.at(-1)?.groupBy)
    .toEqual({ property: 'assignee' })
}

async function divides(page: Page) {
  const { state, edits } = await serveViews(page)
  await open(page)
  await page.getByRole('tab', { name: 'Board', exact: true }).click()
  const board = page.getByRole('group', { name: 'Work item board' })
  async function setting(role: 'menuitem' | 'menuitemradio', name: string) {
    await button(page, 'Board settings').click()
    await page.getByRole(role, { name }).click()
  }
  await setting('menuitemradio', 'Area')
  // The server counts every cell with one question.
  await expect(board.getByRole('group', { name: 'Web 40' })).toBeVisible()
  await expect(board.getByRole('group', { name: 'App 40' })).toBeVisible()
  expect(state.groupings.at(-1)).toMatchObject({
    query: { viewId: 'doing' },
    groupBy: { property: 'status' },
    swimlaneBy: { fieldId: 'area' },
  })
  await setting('menuitem', 'Work in progress limits')
  const dialog = page.getByRole('dialog', { name: 'Work in progress limits' })
  const limit = dialog.getByRole('textbox', { name: 'In progress' })
  await limit.fill('0')
  await button(dialog, 'Done').click()
  await expect(limit).toHaveAccessibleDescription(
    'Enter a whole number above zero.',
  )
  await limit.fill('60')
  await button(dialog, 'Done').click()
  await expect(dialog).toBeHidden()
  await expect(board.getByText('80 items, 20 over the limit')).toBeAttached()
  await confirmSave(page)
  await expect(dirty(page)).toBeHidden()
  expect(edits[0]).toMatchObject({
    mode: 'board',
    replaceCriteria: true,
    board: {
      swimlaneBy: { fieldId: 'area' },
      columnLimits: [{ statusId: 'doing', limit: 60 }],
    },
  })
  await page.reload()
  await expect(board.getByRole('group', { name: 'Web 40' })).toBeVisible({
    timeout: 20_000,
  })
  await setting('menuitemradio', 'None')
  await confirmSave(page)
  await expect(dirty(page)).toBeHidden()
  expect(edits[1]?.board).toEqual({
    columnLimits: [{ statusId: 'doing', limit: 60 }],
  })
}

export const viewFlows = [
  ['a saved view opens, resets and replaces its criteria', 'admin', edits],
  ['a list becomes a personal or shared view', 'admin', creates],
  [
    'a competing view save keeps the draft until a fresh read',
    'admin',
    conflicts,
  ],
  ['quick filters travel in a link and can be edited', 'admin', quick],
  ['a view can be renamed, copied and deleted', 'admin', manages],
  [
    'a module opens its default and can leave a missing view',
    'admin',
    defaults,
  ],
  ['a viewer can read a saved or fixed list', 'viewer', reads],
  ['a saved view remembers its layout', 'admin', layout],
  ['a saved view keeps its scale, color and group', 'admin', looks],
  ['a saved board keeps its lanes and limits', 'admin', divides],
] as const
