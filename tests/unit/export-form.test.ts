import { expect, it } from 'vitest'
import {
  running,
  type ExportJob,
} from '../../domains/work-items/src/export/api'
import { exportInput } from '../../domains/work-items/src/export/input'
import {
  exportColumns,
  exportQuery,
  exportSelection,
} from '../../domains/work-items/src/export/list'
import {
  exportMessage,
  exportState,
} from '../../domains/work-items/src/export/text'

const query = { typeId: 'story', search: 'alpha', sorts: [], filter: undefined }
const list = { query, recordIds: undefined }

it('preserves fixed membership, quick filters and extra criteria without the window or projection', () => {
  const criteria = {
    ...query,
    viewId: 'fixed',
    quickFilterIds: ['mine'],
    filter: {
      property: 'status',
      operator: 'any_of',
      value: ['open'],
    } as const,
    formulaSort: { fieldId: 'score', direction: 'asc' } as const,
  }
  const shown = {
    ...criteria,
    filter: { ...criteria.filter, value: ['open'] },
    fieldIds: ['area'],
    projectId: 'apollo',
    cursor: 'next',
    limit: 40,
    offset: 10,
    displayCode: 'A',
    includeTotal: true,
    positionOf: 'row',
  }
  expect(exportQuery(shown)).toEqual(criteria)
  expect(exportSelection({ mode: 'all', except: new Set() })).toEqual({
    recordIds: undefined,
  })
  expect(
    exportSelection({ mode: 'all', except: new Set(['a']) }),
  ).toBeUndefined()
  expect(exportSelection({ mode: 'some', ids: new Set(['a', 'b']) })).toEqual({
    recordIds: ['a', 'b'],
  })
})

it('starts in table order and offers hidden fields and built-ins once', () => {
  const { columns, visible } = exportColumns(
    [
      {
        id: 'task/owner',
        name: 'Owner',
        type: { kind: 'person', multiple: true },
      },
      {
        id: 'field/notes',
        name: 'Notes',
        type: { kind: 'text', format: 'formatted' },
      },
      { id: 'field/cost', name: 'Cost', type: { kind: 'number' } },
    ],
    {
      id: 'ID',
      title: 'Title',
      code: 'Code',
      type: 'Type',
      status: 'Status',
      parent: 'Parent',
      owner: 'Owner',
      schedule: 'Schedule',
    },
  )
  expect(visible).toEqual([
    '__title',
    '__status',
    '__assignees',
    'cost',
    '__code',
  ])
  expect(columns.map((column) => column.id)).toEqual([
    '__title',
    '__status',
    '__assignees',
    'notes',
    'cost',
    '__code',
    '__id',
    '__type',
    '__parent',
    '__schedule',
  ])
})

it('keeps column order and adds a code only for an importable file without a key', () => {
  const columns = ['area', '__title']
  expect(exportInput(list, columns, 'xlsx', false)).toEqual({
    query,
    columns,
    format: 'xlsx',
    importable: false,
  })
  expect(exportInput(list, columns, 'csv', true)).toEqual({
    query,
    columns: ['area', '__title', '__code'],
    format: 'csv',
    importable: true,
  })
  for (const id of ['__code', '__id']) {
    const ordered = [id, ...columns]
    expect(exportInput(list, ordered, 'csv', true)).toEqual({
      query,
      columns: ordered,
      format: 'csv',
      importable: true,
    })
  }
  expect(columns).toEqual(['area', '__title'])
})
it('checks the final number of columns including the automatic code', () => {
  const ids = Array.from({ length: 84 }, (_, index) => String(index))
  expect(exportInput(list, ids, 'xlsx', true)).toBe('exportColumnLimit')
  expect(exportInput(list, ids, 'xlsx', false)).toMatchObject({ columns: ids })
  expect(exportInput(list, [...ids, '__id'], 'csv', false)).toBe(
    'exportColumnLimit',
  )
  expect(exportInput(list, [], 'csv', true)).toBe('exportColumnLimit')
})
it('accepts up to 5000 explicit rows and leaves out the query', () => {
  const recordIds = Array.from({ length: 5000 }, (_, index) => String(index))
  const columns = ['__title']
  expect(exportInput({ query, recordIds }, columns, 'csv', false)).toEqual({
    recordIds,
    columns,
    format: 'csv',
    importable: false,
  })
  for (const ids of [[], [...recordIds, 'extra']])
    expect(exportInput({ query, recordIds: ids }, columns, 'csv', false)).toBe(
      'exportSelectionLimit',
    )
})
it('stops polling on a terminal status and translates all states', () => {
  const statuses: ExportJob['status'][] = [
    'queued',
    'running',
    'ready',
    'failed',
    'canceled',
  ]
  expect(statuses.map(exportState)).toEqual([
    'exportQueued',
    'exportRunning',
    'exportReady',
    'exportFailed',
    'exportCanceled',
  ])
  expect(
    statuses.filter((status) =>
      running({
        id: 'task',
        format: 'xlsx',
        status,
        expiresAt: '2026-12-03T00:00:00Z',
        exportedRows: 0,
      }),
    ),
  ).toEqual(['queued', 'running'])
})
it('shows specific refusals and never passes unknown server strings through', () => {
  expect(
    [
      'record_export_busy',
      'record_export_limit',
      'record_export_outdated',
      'record_export_not_ready',
      'file_storage_unavailable',
      'forbidden',
      'gone',
      'connection',
      'constructor',
      undefined,
    ].map(exportMessage),
  ).toEqual([
    'exportBusy',
    'exportLimit',
    'exportOutdated',
    'exportNotReady',
    'exportUnavailable',
    'exportForbidden',
    'exportGone',
    'exportConnection',
    'exportUnknown',
    'exportUnknown',
  ])
})
