import { expect } from 'vitest'
import type { connectImport } from '@aster/transport/import'

export const importId = '01981f3e-3f4b-7a6c-8d7e-9f0a1b2c3d4e'
const date = '2026-12-20T00:00:00Z'
const previewHash = 'a'.repeat(64)
const column = {
  index: 0,
  rawHeader: 'Name',
  status: 'matched',
  target: '__title',
}
const session = {
  id: importId,
  projectId: 'apollo',
  typeId: 'story',
  mode: 'create',
  fileFormat: 'csv',
  sourceFormat: 'ones',
  headerMode: 'name',
  headerRows: 1,
  fileName: 'plan.csv',
  mappingRevision: 1,
  columns: [
    {
      index: 0,
      rawHeader: 'Name',
      status: 'error',
      errorCode: 'unknown_column',
    },
  ],
  status: 'pending',
  totalRows: 2,
  validRows: 0,
  errorRows: 0,
  createdRows: 0,
  updatedRows: 0,
  failedRows: 0,
  skippedRows: 0,
  unchangedRows: 0,
  createdAt: date,
  updatedAt: date,
  expiresAt: '2026-12-27T00:00:00Z',
}
const mapped = { ...session, mappingRevision: 2, columns: [column] }
const preview = {
  importId,
  mappingRevision: 2,
  configRevision: 1,
  columns: [column],
  columnErrors: [],
  totalRows: 2,
  creatableRows: 1,
  errorRows: 1,
  updatableRows: 0,
  unchangedRows: 0,
  previewHash,
  rowErrors: [
    {
      rowNumber: 3,
      column: 'Name',
      code: 'required',
      message: 'Missing value',
    },
  ],
}
const queued = {
  ...mapped,
  previewHash,
  queuedAt: date,
  validRows: 1,
  errorRows: 1,
}
const running = { ...queued, status: 'running', startedAt: date }
const canceled = {
  ...running,
  status: 'canceled',
  canceledAt: date,
  skippedRows: 2,
}
const csv = (body: string) =>
  new Blob([body], { type: 'text/csv;charset=utf-8' })
export const importAnswers: readonly (readonly [string, unknown])[] = [
  ['downloadRecordImportTemplate', csv('__title\nTitle\n')],
  ['createRecordImport', session],
  ['updateRecordImportMapping', mapped],
  ['previewRecordImport', preview],
  ['applyRecordImport', queued],
  ['getRecordImport', running],
  ['cancelRecordImport', canceled],
  ['downloadRecordImportErrors', csv('Name,__import_error\n,required')],
]

export async function callImports(
  api: ReturnType<typeof connectImport>,
  signal: AbortSignal,
) {
  const template = await api.downloadRecordImportTemplate('apollo', {
    typeId: 'story',
    format: 'csv',
  })
  expect(await template.text()).toBe('__title\nTitle\n')
  const file = new File(['Name\nPlan\n\n'], 'plan.csv', { type: 'text/csv' })
  expect(
    await api.createRecordImport('apollo', {
      typeId: 'story',
      mode: 'create',
      format: 'csv',
      file,
    }),
  ).toEqual(session)
  expect(
    await api.updateRecordImportMapping('apollo', importId, {
      expectedMappingRevision: 1,
      columns: [{ index: 0, target: '__title' }],
    }),
  ).toEqual(mapped)
  expect(await api.previewRecordImport('apollo', importId)).toEqual(preview)
  expect(
    await api.applyRecordImport(
      'apollo',
      importId,
      { previewHash },
      'import-key',
    ),
  ).toEqual(queued)
  expect(await api.getRecordImport('apollo', importId, signal)).toEqual(running)
  expect(await api.cancelRecordImport('apollo', importId)).toEqual(canceled)
  const errors = await api.downloadRecordImportErrors('apollo', importId)
  expect(await errors.text()).toBe('Name,__import_error\n,required')
}
