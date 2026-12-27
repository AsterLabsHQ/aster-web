import { expect, it } from 'vitest'
import { sendKey } from '../../packages/platform/src/send-key'
import type {
  ImportSession,
  ImportPreview,
  ImportColumn,
} from '../../domains/work-items/src/import/api'
import {
  applyInput,
  availableTargets,
  fileKind,
  mapping,
  previewCount,
  processed,
  running,
} from '../../domains/work-items/src/import/model'
import {
  problem,
  reason,
  resultTitle,
} from '../../domains/work-items/src/import/text'

const columns: ImportColumn[] = [
  { index: 0, rawHeader: 'Owner', status: 'matched', target: 'owner' },
  { index: 2, rawHeader: 'Note', status: 'ignored', ignored: true },
  {
    index: 3,
    rawHeader: 'Unknown',
    status: 'error',
    errorCode: 'unknown_column',
  },
]
const session: ImportSession = {
  id: 'one',
  projectId: 'p',
  typeId: 'story',
  fileName: 'sheet.csv',
  fileFormat: 'csv',
  mode: 'create',
  columns,
  mappingRevision: 3,
  status: 'pending',
  totalRows: 10,
  errorRows: 2,
  validRows: 8,
  createdRows: 0,
  updatedRows: 0,
  unchangedRows: 0,
  failedRows: 0,
  skippedRows: 0,
}
const preview: ImportPreview = {
  importId: session.id,
  mappingRevision: 3,
  configRevision: 9,
  totalRows: 10,
  creatableRows: 8,
  errorRows: 2,
  unchangedRows: 0,
  updatableRows: 0,
  columns: [],
  columnErrors: [],
  rowErrors: [],
  previewHash: 'a'.repeat(64),
}

it('rejects empty, oversized and unsupported files before sending', () => {
  const f = { name: 'data.CSV', size: 10 * 1024 * 1024, type: 'text/csv' }
  expect(fileKind(f)).toBe('csv')
  expect(fileKind({ ...f, name: 'a.XLSX' })).toBe('xlsx')
  expect(fileKind({ ...f, name: 'a.xlsx.zip' })).toBe('wrong_kind')
  expect(fileKind({ ...f, size: f.size + 1 })).toBe('too_large')
  expect(fileKind({ ...f, size: 0 })).toBe('unreadable')
})
it('keeps other column choices, including unrecognized and explicitly ignored columns', () => {
  expect(mapping(columns, 0, '')).toEqual([
    { index: 0, ignored: true },
    { index: 2, ignored: true },
    { index: 3 },
  ])
  expect(mapping(columns, 3, 'name')).toEqual([
    { index: 0, target: 'owner' },
    { index: 2, ignored: true },
    { index: 3, target: 'name' },
  ])
  const targets = [
    'owner',
    'name',
    '__title',
    '__status',
    '__id',
    '__code',
  ].map((id) => ({ id, name: id }))
  expect(
    availableTargets(columns, 3, 'create', targets).map((t) => t.id),
  ).toEqual(['name', '__title'])
  expect(
    availableTargets(columns, 0, 'update', targets).map((t) => t.id),
  ).toEqual(['owner', 'name', '__title', '__id', '__code'])
})
it('requires a current preview for the same unsubmitted session and mapping', () => {
  expect(applyInput(session, preview)).toEqual({
    id: 'one',
    previewHash: preview.previewHash,
  })
  for (const change of [
    { previewHash: '' },
    { importId: 'two' },
    { mappingRevision: 4 },
    { columnErrors: columns },
    { creatableRows: 0 },
  ])
    expect(applyInput(session, { ...preview, ...change })).toBeUndefined()
  expect(applyInput({ ...session, queuedAt: 'now' }, preview)).toBeUndefined()
  expect(
    previewCount('update', { ...preview, updatableRows: 4, unchangedRows: 4 }),
  ).toBe(4)
})
it('binds the retry key to the confirmed preview and session', () => {
  const request = applyInput(session, preview)
  const first = sendKey(undefined, request, () => 'one')
  expect(sendKey(first, applyInput(session, preview), () => 'two')).toEqual(
    first,
  )
  expect(
    sendKey(
      first,
      applyInput(session, { ...preview, previewHash: 'b'.repeat(64) }),
      () => 'two',
    ).key,
  ).toBe('two')
})
it('counts all processed outcomes and distinguishes a queued job from a partial result', () => {
  expect(running({ ...session, queuedAt: 'now' })).toBe(true)
  const done = {
    ...session,
    mode: 'update',
    updatedRows: 4,
    unchangedRows: 3,
    skippedRows: 2,
    failedRows: 1,
    status: 'partially_succeeded',
  } as const
  expect(processed(done)).toBe(10)
  expect(running(done)).toBe(false)
  expect(resultTitle(done)).toBe('importPartial')
})
it('explains column and row issues by code only', () => {
  expect(
    problem({
      index: 0,
      rawHeader: 'Title',
      status: 'error',
      errorCode: 'unknown_column',
    }),
  ).toBe('importUnknownColumn')
  expect(reason('missing_identifier_column')).toBe('importIdentifier')
  expect(reason('conflicting_identifier_mapping')).toBe('importConflict')
  expect(reason('import_row_changed')).toBe('importChanged')
  expect(reason('duplicate_import_record')).toBe('importDuplicate')
  expect(reason('unknown')).toBe('importUnknown')
})
