import { expect, type Locator, type Page } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { createForms } from './creates'
import { serveList } from './record-list'
import { member } from './session'

type Api = components['schemas']
type Scenario = 'correct' | 'update' | 'busy' | 'background'
const path = '/open/v1/projects/apollo/record-imports'
const id = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92'
const one = path + '/' + id
const at = '2026-12-03T09:00:00Z'
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const matched: Api['RecordImportColumn'] = {
  index: 0,
  rawHeader: 'Summary',
  status: 'matched',
  target: '__title',
}
const issue = { code: 'missing_identifier_column', message: 'SERVER_ONLY' }

async function open(page: Page, scenario: Scenario) {
  const { state } = await serveList(page)
  const mode = scenario === 'update' ? 'update' : 'create'
  const job: Api['RecordImportSession'] = {
    id,
    projectId: 'apollo',
    typeId: 'story',
    mode,
    fileName: 'items.csv',
    sourceFormat: 'ones',
    fileFormat: 'csv',
    headerMode: 'name',
    headerRows: 1,
    columns:
      scenario === 'correct'
        ? [
            {
              index: 0,
              rawHeader: 'Summary',
              status: 'error',
              errorCode: 'unknown_column',
              errorMessage: 'SERVER_ONLY',
            },
          ]
        : [matched],
    mappingRevision: 1,
    status: 'pending',
    totalRows: 2,
    validRows: 0,
    errorRows: 0,
    failedRows: 0,
    createdRows: 0,
    updatedRows: 0,
    skippedRows: 0,
    unchangedRows: 0,
    createdAt: at,
    updatedAt: at,
    expiresAt: '2026-12-10T09:00:00Z',
  }
  const hashes = ['a'.repeat(64), 'b'.repeat(64)] as const
  const keys: (string | undefined)[] = []
  let previews = 0
  await page.route(
    '/open/v1/projects/apollo/record-types/story/create-form',
    (route) => route.fulfill({ json: createForms.story }),
  )
  await page.route(path, (route) => {
    const request = route.request()
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    expect(request.headers()['content-type']).toContain(
      'multipart/form-data; boundary=',
    )
    const data = request.postDataBuffer()?.toString()
    expect(data).toContain('name="typeId"\r\n\r\nstory')
    expect(data).toContain('name="mode"\r\n\r\n' + mode)
    expect(data).toContain('name="file"; filename="items.csv"')
    return route.fulfill({ status: 201, json: job })
  })
  await page.route(one + '/mapping', (route) => {
    expect(route.request().method()).toBe('PUT')
    expect(route.request().postDataJSON()).toMatchObject({
      expectedMappingRevision: 1,
      columns: [{ index: 0, target: '__title' }],
    })
    job.columns = [matched]
    job.mappingRevision = 2
    return route.fulfill({ json: job })
  })
  await page.route(one + ':preview', (route) => {
    const preview: Api['RecordImportPreviewResult'] = {
      importId: id,
      configRevision: 1 + previews,
      mappingRevision: job.mappingRevision,
      totalRows: 2,
      creatableRows: mode === 'create' ? 2 : 0,
      updatableRows: 0,
      unchangedRows: 0,
      errorRows: mode === 'update' ? 2 : 0,
      columns: job.columns,
      columnErrors: [],
      rowErrors: mode === 'update' ? [{ rowNumber: 2, ...issue }] : [],
      ...(mode === 'create'
        ? { previewHash: previews === 0 ? hashes[0] : hashes[1] }
        : {}),
    }
    previews++
    return route.fulfill({ json: preview })
  })
  await page.route(one + ':apply', (route) => {
    expect(route.request().postDataJSON()).toEqual({
      previewHash: hashes[keys.length],
    })
    keys.push(route.request().headers()['idempotency-key'])
    expect(keys.at(-1)).toBeTruthy()
    if (scenario === 'busy' || (scenario === 'correct' && keys.length === 1))
      return route.fulfill({
        status: 409,
        json: {
          code:
            scenario === 'busy'
              ? 'record_import_concurrency_limit'
              : 'stale_import_preview',
          message: 'SERVER_ONLY',
        },
      })
    job.status = 'running'
    job.validRows = 2
    return route.fulfill({ status: 202, json: job })
  })
  await page.route(one, (route) => route.fulfill({ json: job }))
  await page.goto('/s/design/p/apollo/m/story', { waitUntil: 'commit' })
  await expect(page.getByRole('grid', { name: 'Work items' })).toHaveAttribute(
    'aria-rowcount',
    '241',
    { timeout: 20000 },
  )
  await button(page, 'List actions').press('Enter')
  await page
    .getByRole('menuitem', { name: 'Import items', exact: true })
    .press('Enter')
  const modal = page.getByRole('dialog', { name: 'Import items', exact: true })
  if (mode === 'update')
    await modal.getByRole('radio', { name: 'Change existing items' }).click()
  const chooser = page.waitForEvent('filechooser')
  await button(modal, 'Choose file').click()
  await (
    await chooser
  ).setFiles({
    name: job.fileName,
    mimeType: 'text/csv',
    buffer: Buffer.from('Summary\nFirst\nSecond\n'),
  })
  await button(modal, 'Next').click()
  if (scenario === 'correct') {
    const field = modal.getByRole('combobox', { name: 'Field for Summary' })
    await field.click()
    await page.getByRole('option', { name: 'Title', exact: true }).click()
    await expect.poll(() => job.mappingRevision).toBe(2)
  }
  await button(modal, 'Check').click()
  async function finish() {
    const before = state.questions.length
    job.createdRows = 2
    job.status = 'succeeded'
    await expect
      .poll(() => state.questions.length, { timeout: 15000 })
      .toBeGreaterThan(before)
  }
  return { modal, keys, job, finish, apply: button(modal, 'Import 2 items') }
}

async function correct(page: Page) {
  const { modal, keys, job, finish, apply } = await open(page, 'correct')
  await apply.click()
  await expect(modal).toContainText(
    'The preview changed. Review it again before importing.',
  )
  await expect(apply).toBeEnabled()
  expect(keys).toHaveLength(1)
  await apply.click()
  await expect(button(modal, 'Cancel the import')).toBeVisible()
  expect(keys).toHaveLength(2)
  expect(keys[1]).not.toBe(keys[0])
  job.createdRows = 1
  await expect(modal).toContainText('1 of 2 rows processed', { timeout: 15000 })
  await finish()
  await expect(modal).toContainText('Created 2 items')
  await page.keyboard.press('Escape')
  await expect(button(page, 'List actions')).toBeFocused()
}
async function missing(page: Page) {
  const { modal, keys } = await open(page, 'update')
  await expect(modal).toContainText(
    'Choose an __id or __code column to identify each item.',
  )
  await expect(modal).not.toContainText('SERVER_ONLY')
  await expect(button(modal, 'Import 0 items')).toBeDisabled()
  await expect(button(modal, 'Download the rows with problems')).toBeVisible()
  await button(modal, 'Back').click()
  await expect(button(modal, 'Check')).toBeEnabled()
  expect(keys).toHaveLength(0)
}
async function busy(page: Page) {
  const { modal, apply } = await open(page, 'busy')
  await apply.click()
  await expect(modal).toContainText('Another import is running.')
  await expect(modal).not.toContainText('SERVER_ONLY')
  await expect(apply).toBeEnabled()
}
async function background(page: Page) {
  const { modal, apply, finish } = await open(page, 'background')
  await apply.click()
  await expect(button(modal, 'Cancel the import')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'List actions')).toBeFocused()
  await finish()
  await expect(page.locator('[data-toast]')).toContainText('Import complete')
}
export const importFlows = [
  [
    'a corrected import needs confirmation again after a stale preview',
    'editor',
    correct,
  ],
  ['an update import requires an identifier column', 'editor', missing],
  ['a second import in one project is refused', 'editor', busy],
  [
    'an import refreshes the list and reports completion after closing',
    'editor',
    background,
  ],
] as const
