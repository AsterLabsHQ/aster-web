import { expect, type Page, type Locator } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { serveList } from './record-list'
import { member } from './session'

type Api = components['schemas']
const path = '/open/v1/projects/apollo/record-exports'
const job: Api['RecordExport'] = {
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91',
  status: 'queued',
  format: 'xlsx',
  exportedRows: 0,
  createdAt: '2026-12-03T09:00:00Z',
  expiresAt: '2026-12-04T09:00:00Z',
}
const one = path + '/' + job.id
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const grid = (page: Page) => page.getByRole('grid', { name: 'Work items' })
const dialog = (page: Page) =>
  page.getByRole('dialog', { name: 'Export', exact: true })
async function open(page: Page, busy = false) {
  const { state } = await serveList(page)
  const requests: Api['RecordExportInput'][] = []
  const items: Api['RecordExport'][] = busy
    ? [
        ...['2', '3', '4'].map((end) => ({
          ...job,
          id: job.id.slice(0, -1) + end,
        })),
        {
          ...job,
          status: 'failed',
          errorCode: 'record_export_limit',
          errorMessage: 'SERVER_ONLY',
        },
      ]
    : []
  await page.route(path, (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: { items } })
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    requests.push(request.postDataJSON() as Api['RecordExportInput'])
    if (busy)
      return route.fulfill({
        status: 409,
        json: { code: 'record_export_busy', message: 'SERVER_ONLY' },
      })
    items.unshift(job)
    return route.fulfill({ status: 202, json: job })
  })
  await page.route(one, (route) => route.fulfill({ json: items[0] }))
  await page.goto('/s/design/p/apollo/m/story', { waitUntil: 'commit' })
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '241', {
    timeout: 20000,
  })
  return { state, requests, items }
}
async function menu(page: Page) {
  await button(page, 'List actions').press('Enter')
  await page
    .getByRole('menuitem', { name: 'Export', exact: true })
    .press('Enter')
  return dialog(page)
}
async function filtered(page: Page) {
  const { requests, items } = await open(page)
  await button(page, 'Filter').click()
  await page.getByRole('option', { name: 'Area' }).click()
  await page.getByRole('option', { name: 'App' }).click()
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '121')
  await page.keyboard.press('Escape')
  const modal = await menu(page)
  await button(modal, 'Remove Status').click()
  await button(modal, 'Export').click()
  await expect.poll(() => requests.length).toBe(1)
  expect(requests[0]?.query).toEqual({
    typeIds: ['story'],
    fieldSorts: [{ property: 'manual', direction: 'asc' }],
    filter: { fieldId: 'area', operator: 'any_of', value: ['app'] },
  })
  expect(requests[0]?.columns).toContain('__title')
  expect(requests[0]?.columns).not.toContain('__status')
  expect(requests[0]?.format).toBe('xlsx')
  await expect(modal).toContainText('Queued')
  await page.keyboard.press('Escape')
  await expect(button(page, 'List actions')).toBeFocused()
  const url = new URL('/saved-file', page.url()).href
  await page.route(one + ':download', (route) =>
    route.fulfill({
      json: {
        fileName: 'export.xlsx',
        sizeBytes: 12,
        sha256: 'a'.repeat(64),
        download: { url, expiresAt: job.expiresAt },
      },
    }),
  )
  items[0] = {
    ...job,
    status: 'ready',
    exportedRows: 120,
    totalRows: 120,
    sizeBytes: 12,
  }
  const download = page.waitForEvent('download')
  await button(page.locator('[data-toast]'), 'Download').click({
    timeout: 15000,
  })
  expect((await download).url()).toBe(url)
}
async function refused(page: Page) {
  await open(page, true)
  const modal = await menu(page)
  await expect(modal).toContainText('50,000')
  await button(modal, 'Export').click()
  await expect(modal).toContainText('Three exports')
  await expect(modal).not.toContainText('SERVER_ONLY')
}
async function selection(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { state, requests } = await open(page)
  for (const n of [1, 4]) {
    await grid(page)
      .getByRole('row')
      .filter({
        has: page.getByRole('rowheader', {
          name: 'Story number ' + String(n),
          exact: true,
        }),
      })
      .getByRole('checkbox')
      .click()
  }
  await button(
    page.getByRole('toolbar', { name: 'Bulk actions' }),
    'More',
  ).click()
  await page.getByRole('menuitem', { name: 'Export', exact: true }).click()
  await button(dialog(page), 'Export').click()
  await expect
    .poll(() => requests[0]?.recordIds)
    .toEqual([state.rows[0]?.id, state.rows[3]?.id])
  expect(requests[0]).not.toHaveProperty('query')
}
export const exportFlows = [
  [
    'a filtered export offers a download after closing the dialog',
    'editor',
    filtered,
  ],
  [
    'the fourth export is refused and failed files explain why',
    'editor',
    refused,
  ],
  ['an export of selected rows sends only their IDs', 'editor', selection],
] as const
