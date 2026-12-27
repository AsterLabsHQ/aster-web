import { expect, type Locator, type Page } from '@playwright/test'
import { serveDefinition, start } from './project-definitions'
import { recordForm, recordId, recordPath, serveRecord } from './records'

const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const box = (scope: Locator, name: string) =>
  scope.getByRole('combobox', { name, exact: true })
const settings = '/s/design/p/apollo/settings?section=fields'

async function chooseColor(
  page: Page,
  control: Locator,
  name: string,
  keys: string[],
) {
  await control.press('Enter')
  await expect(page.getByRole('option', { name, exact: true })).toBeVisible()
  for (const key of keys) await page.keyboard.press(key)
  await page.keyboard.press('Enter')
  await expect(control).toBeFocused()
  await expect(control).toHaveText(name)
}

async function colors(page: Page) {
  const state = await serveDefinition(page)
  const high = { id: 'high', label: 'High', color: 'red', disabled: true }
  state.draft.fields.push({
    id: 'risk',
    key: 'risk',
    name: 'Risk',
    kind: 'select',
    options: [{ id: 'low', label: 'Low' }, high],
  })
  await page.goto(settings, { waitUntil: 'commit' })
  const edit = button(page, 'Edit “Risk”')
  await edit.click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'Edit “Risk”' })
  await expect(
    dialog.getByRole('textbox', { name: 'Name', exact: true }),
  ).toBeFocused()
  const low = box(dialog, 'Color of “Low”')
  await expect(low).toHaveText('No color')
  await chooseColor(page, low, 'Pink', ['End', 'ArrowUp'])
  await expect(low.locator('[data-subtle-tag="pink"]')).toHaveText('Pink')
  high.color = 'blue'
  state.revision += 1
  await button(dialog, 'Save').click()
  await expect(dialog.getByRole('alert')).toContainText('Somebody else changed')
  await expect(dialog).toContainText('The current draft uses Blue for “High”')
  await expect(low).toHaveText('Pink')
  await button(dialog, 'Save').click()
  await expect(edit).toBeFocused()
  expect(state.draft.fields.at(-1)?.options).toEqual([
    { id: 'low', label: 'Low', color: 'pink' },
    high,
  ])

  await page.getByRole('link', { name: 'Workflows', exact: true }).click()
  await button(page, 'Edit “Default”').click()
  const workflow = page.getByRole('dialog', { name: 'Edit “Default”' })
  const open = box(workflow, 'Color of “Open”')
  await expect(open).toHaveText('Brown')
  await chooseColor(page, open, 'No color', ['Home'])
  await chooseColor(page, box(workflow, 'Color of “Closed”'), 'Brown', ['End'])
  await button(workflow, 'Save').click()
  await expect(workflow).toHaveCount(0)
  expect(state.draft.workflows[0]?.statuses).toEqual([
    { id: 'open', name: 'Open', category: 'todo' },
    { id: 'closed', name: 'Closed', category: 'done', color: 'brown' },
  ])
  expect(state.draft.workflows[0]?.transitions).toEqual(
    start.workflows[0]?.transitions,
  )
  await button(page, 'Review and publish').click()
  await button(
    page.getByRole('dialog', { name: 'Publish changes' }),
    'Publish',
  ).click()
  await expect(page.getByText('Changes published')).toBeVisible()
  expect(state.published).toEqual(state.draft)
}

async function numbers(page: Page) {
  const state = await serveDefinition(page)
  await page.goto(settings, { waitUntil: 'commit' })
  await button(page, 'Edit “Size”').click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'Edit “Size”' })
  const unit = dialog.getByRole('textbox', { name: 'Unit or currency' })
  await expect(unit).toHaveValue('points')
  await expect(dialog).toContainText('12345.7 points')
  await box(dialog, 'Decimal places').click()
  await page.getByRole('option', { name: '2', exact: true }).click()
  await dialog.getByRole('checkbox', { name: 'Separate thousands' }).check()
  await dialog.getByRole('checkbox', { name: 'Show as a percentage' }).check()
  await unit.fill('X'.repeat(17))
  await button(dialog, 'Save').click()
  await expect(unit).toHaveAccessibleDescription(
    'Use up to 16 characters on one line.',
  )
  expect(state.revision).toBe(0)
  await unit.fill('EUR')
  await expect(dialog).toContainText('1,234,567.89% EUR')
  const size = state.draft.fields[0]
  if (!size) throw new Error('Missing size')
  size.numberFormat = { unit: 'days', decimals: 6 }
  state.revision += 1
  await button(dialog, 'Save').click()
  await expect(dialog.getByRole('alert')).toContainText('Somebody else changed')
  await expect(dialog).toContainText(
    'The current draft shows 12345.678912 days',
  )
  await expect(unit).toHaveValue('EUR')
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  expect(state.draft.fields[0]?.numberFormat).toEqual({
    decimals: 2,
    grouping: true,
    style: 'percent',
    unit: 'EUR',
  })
  await button(page, 'Edit “Total”').click()
  const total = page.getByRole('dialog', { name: 'Edit “Total”' })
  await box(total, 'Decimal places').click()
  await page.getByRole('option', { name: '0', exact: true }).click()
  await expect(total).toContainText('Example display · 12346')
  await button(total, 'Save').click()
  await expect(total).toHaveCount(0)
  expect(state.draft.fields[1]).toEqual({
    ...start.fields[1],
    numberFormat: { decimals: 0 },
  })
}

async function item(page: Page) {
  const { state } = await serveRecord(page)
  Object.assign(state.record, { statusColor: 'brown' })
  state.record.values.effort = 1250.125
  state.record.values.score = '9007199254740993.995'
  const numberFormat = { decimals: 2, grouping: true, unit: 'EUR' }
  await page.route(
    '/open/v1/projects/apollo/records/' + recordId + '/detail-form',
    (route) =>
      route.fulfill({
        json: {
          ...recordForm,
          recordRevision: state.record.revision,
          fields: recordForm.fields.map((field) => {
            if (field.id === 'effort' || field.id === 'score')
              return { ...field, numberFormat }
            if (field.id === 'area')
              return {
                ...field,
                options: [
                  { id: 'web', label: 'Web', color: 'pink' },
                  { id: 'app', label: 'App', color: 'brown' },
                ],
              }
            return field
          }),
        },
      }),
  )
  await page.goto(recordPath, { waitUntil: 'commit' })
  const effort = page.getByRole('button', { name: /^Edit Effort/ })
  await expect(effort).toContainText('1,250.13 EUR', firstPage)
  await expect(
    page
      .getByRole('definition')
      .filter({ hasText: '9,007,199,254,740,994.00 EUR' }),
  ).toBeVisible()
  await effort.click()
  const input = page.getByRole('textbox', { name: 'Effort' })
  await expect(input).toHaveValue('1250.125')
  await input.fill('12222.125')
  await input.press('Enter')
  await expect(effort).toContainText('12,222.13 EUR')
  await expect.poll(() => state.seen[0]?.values).toEqual({ effort: 12222.125 })
  const status = page.getByRole('button', { name: /^Edit Status/ })
  await expect(status.locator('[data-subtle-tag="brown"]')).toHaveText('Open')
  const area = page.getByRole('button', { name: /^Edit Area/ })
  await expect(area.locator('[data-subtle-tag="pink"]')).toHaveText('Web')
  await area.click()
  const app = page.getByRole('option', { name: 'App' })
  await expect(app.locator('[data-subtle-tag="brown"]')).toHaveText('App')
  await app.click()
  await expect(area.locator('[data-subtle-tag="brown"]')).toHaveText('App')
  await expect.poll(() => state.seen[1]?.values).toEqual({ area: 'app' })
}

export const fieldLooksFlows = [
  [
    'an administrator colors choices and statuses from the keyboard',
    'admin',
    colors,
  ],
  [
    'number formats keep exact values through a draft conflict',
    'admin',
    numbers,
  ],
  [
    'an item displays configured numbers and edits plain values',
    'editor',
    item,
  ],
] as const
