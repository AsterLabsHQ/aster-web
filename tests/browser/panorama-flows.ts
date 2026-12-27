import { expect, type Locator, type Page } from '@playwright/test'
import { nextProject } from './panorama-schemas'
import {
  accessRevision,
  binRevision,
  mappings,
  path,
  revision,
  servePanoramas,
  sources,
} from './panorama-server'
import { record, recordId } from './records'

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const menu = (page: Page, name: string) =>
  page.getByRole('menuitem', { name, exact: true })
const grid = (page: Page) => page.getByRole('grid', { name: 'Delivery' })
const first = { timeout: 20_000 }
async function choose(page: Page, label: string, name: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name, exact: true }).click()
}

async function stableColumns(page: Page, table: Locator) {
  const header = (name: string) =>
    table
      .getByRole('columnheader', { name, exact: true })
      .evaluateHandle((element) => element)
  const title = await header('Title')
  const effort = await header('Effort')
  const widths = () =>
    page.evaluate(
      ([left, right]) => {
        if (!left.isConnected || !right.isConnected)
          throw Error('Headers were replaced')
        return [
          left.getBoundingClientRect().width,
          right.getBoundingClientRect().width,
        ] as const
      },
      [title, effort] as const,
    )
  const before = await widths()
  const rows = table.getByRole('row')
  const visible = await rows.count()
  await page.setViewportSize({ width: 1440, height: 1100 })
  await expect.poll(() => rows.count()).toBeGreaterThan(visible)
  expect(await widths()).toEqual(before)
  await page.setViewportSize({ width: 1640, height: 900 })
  await expect(rows).toHaveCount(visible)
  expect(await widths()).toEqual(before)
  await table.press('Control+Home')
  await table.press('End')
  await table.press('F2')
  const column = table.getByRole('columnheader', { name: 'Effort' })
  await expect(column.getByRole('separator')).toBeFocused()
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Enter')
  await expect(table).toBeFocused()
  await expect.poll(async () => (await widths())[1]).toBeGreaterThan(before[1])
  const [, chosen] = await widths()
  await title.dispose()
  await effort.dispose()
  return chosen
}

async function read(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 })
  const state = await servePanoramas(page, false)
  await page.goto('/')
  await page
    .getByRole('link', { name: 'Cross-project views', exact: true })
    .click(first)
  await expect(page).toHaveURL('/views')
  const row = page.getByRole('listitem').filter({ hasText: 'Delivery' })
  await expect(row).not.toContainText('Voyager')
  await expect(row).not.toContainText('Apollo')
  await expect(row).toContainText('Design')
  await expect(row).toContainText('Shared')
  await expect(row).not.toContainText('Trailer')
  await row.getByRole('link').click()
  await expect(page).toHaveURL(path)
  const table = grid(page)
  const title = table.getByText(record.title, { exact: true })
  await expect(title).toBeVisible(first)
  await expect(
    table.getByRole('row').filter({ hasText: record.title }),
  ).toContainText('12.50')
  await expect(button(page, 'View actions')).toHaveCount(0)
  await table.getByRole('checkbox', { name: /^Select Export/ }).click()
  await expect(button(page, 'Remove from view')).toHaveCount(0)
  await table.getByRole('checkbox', { name: /^Select Export/ }).click()
  const chosen = await stableColumns(page, table)
  await title.click()
  const drawer = page.getByRole('dialog', { name: 'STORY-42 ' + record.title })
  await expect(drawer).toBeFocused()
  await expect(drawer).toBeInViewport()
  await expect(page).toHaveURL(path + '?project=apollo&record=' + recordId)
  await page.goBack()
  await expect(page).toHaveURL(path)
  await expect(drawer).toHaveCount(0)
  await expect(table).toBeFocused()
  await nextProject(page, table, state.queries)
  await page
    .getByRole('searchbox', { name: 'Search items' })
    .fill('spreadsheet')
  await expect(title).toBeVisible()
  await button(table, 'Effort').click()
  await expect
    .poll(() => state.queries.at(-1))
    .toMatchObject({
      search: 'spreadsheet',
      sortColumnId: 'cost',
      sortDirection: 'asc',
    })
  await button(page, 'Group').click()
  await page.getByRole('option', { name: 'Effort', exact: true }).click()
  await expect.poll(() => state.queries.at(-1)?.groupColumnId).toBe('cost')
  await page.keyboard.press('Escape')
  const grouped = table.getByRole('columnheader', { name: 'Group by Effort' })
  expect(await grouped.evaluate((el) => el.getBoundingClientRect().width)).toBe(
    chosen,
  )
  await button(page, 'Filter').click()
  await page.getByRole('option', { name: 'Effort', exact: true }).click()
  const value = page.getByRole('textbox', { name: 'Value for Effort' })
  await value.fill('12.50')
  await value.press('Enter')
  await expect
    .poll(() => state.queries.at(-1)?.filter)
    .toEqual({ fieldId: 'cost', operator: 'eq', value: 12.5 })
}

async function edit(page: Page) {
  const state = await servePanoramas(page)
  await page.goto('/views')
  const row = page.getByRole('listitem').filter({ hasText: 'Delivery' })
  await expect(row).toContainText('Apollo', first)
  await expect(row).toContainText('Voyager')
  const opener = button(page, 'New view')
  await opener.click(first)
  const form = page.getByRole('dialog')
  const name = form.getByRole('textbox', { name: 'Name', exact: true })
  await expect(name).toBeFocused()
  await name.fill('Both projects')
  for (const project of ['Apollo', 'Voyager']) {
    await choose(page, 'Project', project)
    await choose(page, 'Item type', 'Story')
  }
  await button(form, 'Suggest columns').click()
  const heading = form.getByRole('textbox', { name: 'Heading' })
  await expect(heading).toHaveValue('Effort')
  await heading.fill('Estimate')
  await button(form, 'Create').click()
  await expect(page).toHaveURL(path)
  expect(state.creates).toEqual([
    {
      name: 'Both projects',
      spaceId: 'design',
      visibility: 'private',
      scope: 'condition',
      sources,
      columns: [{ name: 'Estimate', id: expect.any(String), mappings }],
    },
  ])
  await expect(
    page
      .getByRole('grid', { name: 'Both projects' })
      .getByRole('columnheader', { name: /Estimate/ }),
  ).toBeVisible()
  const actions = button(page, 'View actions')
  await actions.click()
  await menu(page, 'Edit view').click()
  await name.fill('Mine')
  await button(form, 'Save').click()
  await expect(form).toContainText('Launch schedule')
  await expect(name).toHaveValue('Mine')
  await expect(button(form, 'Save')).toBeDisabled()
  expect(state.edits).toEqual([{ revision, name: 'Mine' }])
  await page.keyboard.press('Escape')
  await expect(actions).toBeFocused()
}

async function fixed(page: Page) {
  const state = await servePanoramas(page)
  await page.goto(path)
  await button(page, 'View actions').click(first)
  await menu(page, 'Manage access').click()
  const form = page.getByRole('dialog', { name: 'Manage access' })
  await form.getByRole('radio', { name: /Selected members/ }).click()
  await choose(page, 'Add a member', 'Liam Chen')
  await choose(page, 'Role of Liam Chen', 'Collaborator')
  await choose(page, 'Add a group', 'Reviewers (organization)')
  await button(form, 'Save').click()
  await expect(form).toHaveCount(0)
  expect(state.grants).toEqual([
    {
      revision: accessRevision,
      mode: 'restricted',
      grants: [{ memberId: 'liam', role: 'collaborator' }],
      groupGrants: [{ groupId: 'qa', role: 'viewer' }],
    },
  ])
  await grid(page)
    .getByRole('checkbox', { name: 'Select ' + record.title })
    .click()
  const bar = page.getByRole('toolbar', { name: 'Selected items' })
  await expect(bar).toContainText('1 selected')
  await button(bar, 'Remove from view').click()
  const question = page.getByRole('alertdialog')
  await expect(question).toContainText(record.title)
  await button(question, 'Remove from view').click()
  await expect(page.getByText('No items match this view')).toBeVisible()
  expect(state.removed).toEqual([
    { revision, removeRecords: [{ projectId: 'apollo', recordId }] },
  ])
}

async function revoked(page: Page) {
  const state = await servePanoramas(page, true, true)
  await page.goto(path)
  await button(page, 'View actions').click(first)
  await menu(page, 'Manage access').click()
  const form = page.getByRole('dialog', { name: 'Manage access' })
  await choose(page, 'Add a member', 'Liam Chen')
  await expect(form).toContainText('Liam Chen')
  await button(form, 'Save').click()
  await expect(form).toContainText('You don’t have permission')
  await expect(form).not.toContainText('Liam Chen')
  await expect(button(form, 'Save')).toHaveCount(0)
  expect(state.grants).toHaveLength(1)
}

async function recycle(page: Page) {
  const state = await servePanoramas(page)
  await page.goto(path)
  await button(page, 'View actions').click(first)
  await menu(page, 'Move to recycle bin').click()
  const question = page.getByRole('alertdialog')
  await expect(question).toContainText('Delivery')
  await button(question, 'Move to recycle bin').click()
  await expect(page).toHaveURL('/views')
  expect(state.deleted).toEqual([revision])
  await page.goto('/recycle-bin')
  await button(page, 'Restore Delivery').click()
  await expect(page.getByText('Delivery restored')).toBeVisible()
  expect(state.restored).toEqual([{ revision: binRevision }])
  await button(
    page.getByRole('region', { name: 'Notifications' }),
    'Open',
  ).click()
  await expect(grid(page).getByText(record.title)).toBeVisible()
}

export const panoramaFlows = [
  [
    'cross-project views open items and continue a server query',
    'viewer',
    read,
  ],
  [
    'cross-project views suggest mappings and keep edits after a conflict',
    'admin',
    edit,
  ],
  ['cross-project views manage grants and remove fixed items', 'admin', fixed],
  [
    'cross-project views hide grants when access is revoked and reloading fails',
    'admin',
    revoked,
  ],
  [
    'cross-project views confirm deletion and restore in their home space',
    'admin',
    recycle,
  ],
] as const
