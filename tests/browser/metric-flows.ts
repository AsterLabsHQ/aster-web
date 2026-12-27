import { expect, type Page } from '@playwright/test'
import {
  boardId,
  chartId,
  input,
  revisions,
  serveMetrics,
} from './metric-server'
import { record } from './records'

const project = '/s/design/p/apollo'
const list = project + '/boards'
const board = list + '/' + boardId
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const card = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true })
const menu = (page: Page, name: string) =>
  page.getByRole('menuitem', { name, exact: true })
const chartName = (page: Page) =>
  page.getByRole('textbox', { name: 'Chart name' })
const firstBar = (page: Page) =>
  card(page, 'Arrivals')
    .getByRole('toolbar')
    .getByRole('button', { name: /2026-12.*2/ })

async function create(page: Page) {
  const state = await serveMetrics(page, 'new')
  await page.goto(project)
  await button(page, 'Metric boards').click()
  await expect(page).toHaveURL(list)
  await button(page, 'New board').click()
  const name = page.getByRole('textbox', { name: 'Board name' })
  await expect(name).toBeFocused()
  await name.fill('Delivery')
  await button(page, 'Create').click()
  await expect(page).toHaveURL(board)
  await button(page, 'New chart').click()
  await expect(chartName(page)).toBeFocused()
  await chartName(page).fill('Arrivals')
  await expect(page.getByRole('dialog')).toContainText(
    'The chart will appear after you save it.',
  )
  await button(page, 'Save chart').click()
  await expect(firstBar(page)).toBeVisible()
  expect(state.writes).toEqual([{ name: 'Delivery' }, input])
  await button(page, 'Refresh board').click()
  await expect.poll(() => state.queries.length).toBe(2)
}

async function conflict(page: Page) {
  const state = await serveMetrics(page, 'conflict')
  await page.goto(board)
  const more = button(page, 'Chart actions for Arrivals')
  await more.click()
  await menu(page, 'Edit').click()
  await chartName(page).fill('My chart')
  await button(page, 'Save chart').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('Their chart')
  await expect(chartName(page)).toHaveValue('My chart')
  await expect(button(page, 'Save chart')).toBeDisabled()
  expect(state.writes).toHaveLength(1)
  await button(page, 'Keep editing my version').click()
  await button(page, 'Save chart').click()
  await expect(dialog).toBeHidden()
  await expect(button(page, 'Chart actions for My chart')).toBeFocused()
  expect(state.writes).toEqual([
    { ...input, revision: 3, name: 'My chart' },
    {
      ...input,
      revision: 4,
      name: 'My chart',
      layout: { ...input.layout, wide: true },
    },
  ])
}

async function drill(page: Page) {
  const state = await serveMetrics(page, 'drill')
  await page.goto(board)
  await firstBar(page).click()
  const first = {
    ...revisions,
    keys: ['2026-12-01'],
    measureId: 'm1',
    limit: 50,
  }
  await expect(button(page, 'First item')).toBeVisible()
  await button(page, 'Next page').click()
  await button(page, record.title).click()
  expect(state.drills).toEqual([first, { ...first, cursor: 'more' }])
  await expect(page.getByRole('dialog')).toContainText(record.title)
  await expect(page).toHaveURL(board)
}
async function stale(page: Page) {
  const state = await serveMetrics(page, 'stale')
  await page.goto(board)
  await firstBar(page).press('Enter')
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'The data changed',
  )
  await expect.poll(() => state.queries.length).toBe(2)
  expect(state.drills).toHaveLength(1)
}

async function failure(page: Page) {
  const state = await serveMetrics(page, 'failure')
  await page.goto(board)
  await expect(firstBar(page)).toBeVisible()
  const failed = card(page, 'Departures')
  await failed.getByRole('button', { name: 'Try again' }).click()
  await expect(failed.getByRole('toolbar')).toBeVisible()
  expect(state.queries.filter((id) => id === chartId)).toHaveLength(1)
  await expect(card(page, 'Arrivals')).toContainText(
    'only include items you can see',
  )
}

async function viewer(page: Page) {
  await serveMetrics(page, 'viewer')
  await page.goto(list)
  const link = page.getByRole('link', { name: /Delivery/ })
  await expect(page.getByText('Only some people')).toBeVisible()
  await expect(button(page, 'New board')).toHaveCount(0)
  await link.click()
  await expect(firstBar(page)).toBeVisible()
  await expect(
    page.getByRole('button', { name: /New chart|Board actions|Chart actions/ }),
  ).toHaveCount(0)
}

async function unknown(page: Page) {
  const state = await serveMetrics(page, 'unknown')
  await page.goto(board)
  const more = button(page, 'Chart actions for Arrivals')
  await expect(card(page, 'Arrivals').getByRole('table')).toContainText('2')
  await more.click()
  await menu(page, 'Edit').click()
  await expect(
    page.getByRole('dialog', { name: 'Chart details' }),
  ).toContainText('Funnel')
  await expect(button(page, 'Save chart')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await more.click()
  await menu(page, 'Full width').click()
  await expect
    .poll(() => state.writes)
    .toEqual([
      {
        ...input,
        display: { ...input.display, type: 'funnel' },
        revision: 3,
        layout: { ...input.layout, wide: true },
      },
    ])
}

export const metricFlows = [
  ['an administrator creates a board and a chart', 'admin', create],
  [
    'a conflicting chart edit keeps the draft until a decision',
    'editor',
    conflict,
  ],
  ['a bar opens its items at the displayed revisions', 'editor', drill],
  ['a failed chart retries independently of its neighbours', 'editor', failure],
  ['a board viewer sees no editing commands', 'viewer', viewer],
  ['an unsupported chart stays intact when resized', 'editor', unknown],
  ['a stale drilldown refreshes its chart', 'editor', stale],
] as const
