import { expect, type Locator, type Page } from '@playwright/test'
import { base, serveAutomation, serveFailedRuns } from './automation-server'
import { record, recordPath } from './records'

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const first = { timeout: 20_000 }
const open = (page: Page) =>
  page.goto('/s/design/p/apollo/settings?section=automation', {
    waitUntil: 'commit',
  })

async function choose(page: Page, label: string, name: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name, exact: true }).click()
}

async function create(page: Page) {
  const state = await serveAutomation(page)
  await open(page)
  await expect(
    page.getByText('Rules take effect as soon as you save.', { exact: false }),
  ).toBeVisible(first)
  const launch = button(page, 'New rule')
  await launch.click(first)
  const dialog = page.getByRole('dialog', { name: 'New rule' })
  const name = dialog.getByRole('textbox', { name: 'Rule name' })
  await expect(name).toBeFocused()
  await expect(name).toBeInViewport({ ratio: 1 })
  await name.fill(base.name)
  await choose(page, 'Item type', 'Story')
  await dialog.getByRole('checkbox', { name: 'Include imported items' }).check()
  await button(dialog, 'Add condition').click()
  await choose(page, 'Field or property', 'Size')
  await choose(page, 'Comparison', 'is less than')
  await dialog.getByRole('textbox', { name: 'Value', exact: true }).fill('3')
  await choose(page, 'Add a field', 'Size')
  await dialog.getByRole('textbox', { name: 'Size', exact: true }).fill('5.00')
  await choose(page, 'Add step', 'Set dates')
  await choose(page, 'Due date', 'Day of the run')
  await dialog
    .getByRole('button', { name: /^Move .*Set dates/ })
    .press('ArrowUp')
  await button(dialog, 'Create and turn on').click()
  await expect(dialog).toHaveCount(0)
  await expect(launch).toBeFocused()
  await expect(page.getByRole('list', { name: 'Rules' })).toContainText(
    'When someone creates or imports a Story, change the planned dates, then set Size',
  )
  expect(state.writes).toEqual([
    {
      expectedRevision: 0,
      name: base.name,
      installationId: base.installationId,
      enabled: true,
      trigger: { ...base.trigger, includeImported: true },
      conditionMatch: 'all',
      conditions: [{ fieldId: 'size', operator: 'lt', value: 3 }],
      actions: [{ kind: 'set_dates', dueDate: 'today' }, ...base.actions],
    },
  ])
  expect(state.definition.revision).toBe(0)
}

async function stale(page: Page) {
  const state = await serveAutomation(page, base)
  await open(page)
  await button(page, 'Open ' + base.name).click(first)
  const dialog = page.getByRole('dialog')
  const name = dialog.getByRole('textbox', { name: 'Rule name' })
  await name.fill('Still working')
  state.rule = { ...base, name: 'Other edit', revision: 8 }
  const save = button(dialog, 'Save')
  await save.click()
  await expect(dialog).toContainText('Your input is still here.')
  await expect(dialog).toContainText('Other edit')
  await expect(dialog).not.toContainText('Server detail')
  await expect(name).toHaveValue('Still working')
  await expect(save).toBeDisabled()
  await button(dialog, 'Cancel').click()
  const discard = page.getByRole('alertdialog', {
    name: 'Discard your changes?',
  })
  await button(discard, 'Discard changes').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'Open Other edit')).toBeVisible()
  expect(state.writes).toMatchObject([
    { expectedRevision: 7, name: 'Still working' },
  ])
}

async function scheduled(page: Page) {
  const trigger: typeof base.trigger = {
    eventType: 'work_item.dwell_elapsed',
    typeId: 'story',
    workflowId: 'default',
    statusId: 'open',
    dwell: { source: 'status', durationMinutes: 480 },
  }
  const state = await serveAutomation(page, { ...base, trigger })
  await open(page)
  const list = page.getByRole('list', { name: 'Rules' })
  await expect(list).toContainText('480', first)
  await expect(list).toContainText('Open')
  await button(list, 'Open ' + base.name).click()
  const dialog = page.getByRole('dialog', { name: 'Edit ' + base.name })
  await expect(
    dialog.getByRole('textbox', { name: 'Duration in minutes' }),
  ).toHaveValue('480')
  await expect(
    dialog.getByRole('combobox', { name: 'Status', exact: true }),
  ).toContainText('Open')
  await button(dialog, 'Cancel').click()
  await expect(dialog).toHaveCount(0)
  const enabled = list.getByRole('switch', { name: 'Enable ' + base.name })
  await enabled.click()
  await expect(enabled).not.toBeChecked()
  await expect(enabled).not.toHaveAttribute('aria-busy', 'true')
  await enabled.click()
  await expect(enabled).toBeChecked()
  await expect(enabled).not.toHaveAttribute('aria-busy', 'true')
  expect(state.pauses).toEqual([{ expectedRevision: 7 }])
  expect(state.writes).toEqual([
    {
      expectedRevision: 8,
      name: base.name,
      installationId: base.installationId,
      enabled: true,
      trigger,
      conditionMatch: 'all',
      conditions: [],
      actions: base.actions,
    },
  ])
  await button(list, 'More for ' + base.name).click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  const question = page.getByRole('alertdialog', {
    name: 'Remove “' + base.name + '”?',
  })
  await expect(question).toBeVisible()
  expect(state.removed).toEqual([])
  await button(question, 'Remove').click()
  await expect(question).toHaveCount(0)
  await expect(page.getByText('No rules yet')).toBeVisible()
  await expect(list).toHaveCount(0)
  expect(state.removed).toEqual(['9'])
}

async function failure(page: Page) {
  const reasonCode = await serveFailedRuns(page)
  await open(page)
  await expect(page.getByRole('list', { name: 'Rules' })).toContainText(
    'Failed',
    first,
  )
  await button(page, 'More for ' + base.name).click()
  await page.getByRole('menuitem', { name: 'Runs' }).click()
  const dialog = page.getByRole('dialog', { name: 'Runs of ' + base.name })
  const step = dialog
    .getByRole('list', { name: 'Step results' })
    .getByRole('listitem')
    .filter({ hasText: 'Assign people' })
  await expect(step).toContainText('No eligible assignees were available.')
  await expect(dialog).not.toContainText(reasonCode)
  await button(dialog, 'Show rule').click()
  await expect(dialog).toContainText('assign it to its creator')
  await button(dialog, 'Load more').click()
  await expect(dialog).toContainText('The item didn’t meet the conditions.')
  await dialog.getByRole('link', { name: 'Open item' }).first().click()
  await expect(page).toHaveURL(recordPath)
  await expect(
    page.getByRole('main').getByRole('heading', { level: 2 }),
  ).toHaveText(record.title, first)
}

async function missing(page: Page) {
  await serveAutomation(page, base, false)
  await open(page)
  await expect(
    page.getByText('No application can run rules in this project.'),
  ).toBeVisible(first)
  await expect(button(page, 'New rule')).toHaveCount(0)
  await expect(button(page, 'Open ' + base.name)).toBeEnabled()
}

export const automationFlows = [
  [
    'a new automation rule saves its condition and reordered steps',
    'admin',
    create,
  ],
  ['a stale automation rule keeps the unsaved input', 'admin', stale],
  [
    'a dwell rule keeps all its settings through pause and resume',
    'admin',
    scheduled,
  ],
  [
    'a failed automation run explains its steps and opens the item',
    'admin',
    failure,
  ],
  [
    'a project without an executor explains how to enable automation',
    'admin',
    missing,
  ],
] as const
