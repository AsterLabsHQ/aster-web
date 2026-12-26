import { afterEach, expect, it, vi } from 'vitest'
import { openRecordList } from '../../apps/web/src/server/record-list'
import type { RecordQuestion } from '../../domains/work-items/src/record/api'
import { record, recordId } from '../browser/records'
import { member } from '../browser/session'

const base = '/open/v1/projects/apollo/records'
const query = base + ':query'
const capabilities = base + ':capabilities'
const targets = base + '/batch-transition:targets'
const { signal } = new AbortController()
const question: RecordQuestion = {
  projectId: 'apollo',
  typeId: 'task',
  search: 'brief',
  filter: {
    all: [
      { property: 'status', operator: 'any_of', value: ['open'] },
      {
        property: 'due_date',
        operator: 'within',
        relativeDate: { unit: 'week', from: 0, to: 1 },
      },
    ],
  },
  sorts: [{ property: 'due_date', direction: 'desc' }],
}
const configRevision = 7
const row = {
  id: recordId,
  typeId: 'task',
  title: 'Prepare the brief',
  status: 'open',
  statusName: 'Awaiting design',
  statusCategory: 'todo',
  statusColor: 'teal',
  hasNewWorkflowVersion: true,
  schedule: { dueDate: '2026-12-17', estimateMinutes: 0 },
  sprintId: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91',
  createdAt: '2026-12-03T09:00:00Z',
  revision: record.revision,
  canEdit: false,
  values: {},
  assigneeIds: [],
}
const grant = { id: recordId, actions: ['transition'], writableFieldIds: [] }
const step = {
  id: recordId,
  status: row.status,
  batchAllowed: false,
  targets: [{ status: 'doing', allowed: true, requiresForm: true }],
}
const range = { offset: 100, limit: 100 }
const page = { configRevision, items: [row], total: 101 }
const rights = { configRevision, items: [grant] }
const moves = { configRevision, items: [step] }

afterEach(() => {
  vi.unstubAllGlobals()
})

function serve(answers: readonly object[], onRead?: (path: string) => void) {
  const sent: { path: string; body: unknown }[] = []
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    if (typeof init.body !== 'string') throw Error('LIST_REQUEST_BODY')
    const answer = answers[sent.length]
    sent.push({ path, body: JSON.parse(init.body) as unknown })
    if (!answer) throw Error('LIST_UNEXPECTED_REQUEST')
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('X-CSRF-Token')).toBe(member.csrfToken)
    onRead?.(path)
    return Promise.resolve(Response.json(answer))
  })
  const list = openRecordList({
    token: () => member.csrfToken,
    guard: (reply) => reply,
    checkRights: () => Promise.resolve(),
  })
  return { sent, list }
}

it('locates without fetching rights and joins a window to its own grants and groups of 50 targets', async () => {
  const ids = Array.from(
    { length: 52 },
    (_, at) => recordId.slice(0, -3) + String(100 + at),
  )
  const rows = ids.map((id, index) => ({ ...row, id, canEdit: index === 0 }))
  const updates = {
    actions: ['update', 'batchUpdate'],
    writableFieldIds: ['area'],
  }
  const grants = ids.map((id, index) => ({
    ...(index === 0 ? updates : grant),
    id,
  }))
  const steps = ids.slice(1).map((id) => ({ ...step, id }))
  const { list, sent } = serve([
    { configRevision, items: [row], position: 0 },
    { configRevision, items: rows, total: 152 },
    { configRevision, items: grants },
    { configRevision, items: steps.slice(0, 50) },
    { configRevision, items: steps.slice(50) },
  ])
  expect(await list.locate(question, recordId, signal)).toBe(0)
  const result = await list.query(question, range, signal)
  const criteria = {
    typeIds: ['task'],
    search: 'brief',
    filter: question.filter,
    fieldSorts: question.sorts,
  }
  expect(sent).toEqual([
    {
      path: query,
      body: {
        ...criteria,
        limit: 1,
        includeTotal: false,
        positionOf: recordId,
      },
    },
    { path: query, body: { ...criteria, ...range, includeTotal: true } },
    { path: capabilities, body: { recordIds: ids } },
    { path: targets, body: { recordIds: ids.slice(1, 51) } },
    { path: targets, body: { recordIds: ids.slice(51) } },
  ])
  expect(result).toEqual({
    configRevision,
    total: 152,
    items: rows.map((item, index) => ({
      ...item,
      actions: {
        update: index === 0,
        batchUpdate: index === 0,
        transition: index > 0,
      },
      writableFieldIds: index === 0 ? ['area'] : [],
      batchAllowed: false,
      targets: index === 0 ? [] : step.targets,
    })),
  })
})

it('accepts an absent position and an empty window, but requires the requested total', async () => {
  const empty = { configRevision, items: [] }
  const { list, sent } = serve([empty, { ...empty, total: 0 }, empty])
  expect(await list.locate(question, recordId, signal)).toBeNull()
  expect(await list.query(question, range, signal)).toEqual({
    ...empty,
    total: 0,
  })
  await expect(list.query(question, range, signal)).rejects.toThrow(
    'RECORDS_TOTAL',
  )
  expect(sent.map(({ path }) => path)).toEqual([query, query, query])
})

it('locates and reads through the same saved view, quick filters and explicit ordering', async () => {
  const empty = { configRevision, items: [] }
  const { list, sent } = serve([empty, { ...empty, total: 0 }, empty])
  const selected = {
    viewId: 'review',
    quickFilterIds: ['mine', 'today'],
    fieldIds: ['goal', 'area'],
    sort: 'created_desc' as const,
  }
  const current = {
    ...question,
    ...selected,
    search: '',
    filter: undefined,
    sorts: [],
  }
  await list.locate(current, recordId, signal)
  await list.query(current, range, signal)
  const formulaSort = { fieldId: 'score', direction: 'desc' } as const
  await list.locate({ ...question, formulaSort, sorts: [] }, recordId, signal)
  const locate = { limit: 1, includeTotal: false, positionOf: recordId }
  const typeIds = ['task']
  expect(sent).toEqual([
    { path: query, body: { ...selected, ...locate, typeIds } },
    {
      path: query,
      body: { ...selected, ...range, typeIds, includeTotal: true },
    },
    {
      path: query,
      body: {
        ...locate,
        typeIds,
        search: question.search,
        filter: question.filter,
        formulaSort,
      },
    },
  ])
})

it('rejects unknown view operands and incompatible ordering before sending a window', async () => {
  const { list, sent } = serve([])
  for (const patch of [
    { viewId: 'bad/view' },
    { quickFilterIds: ['mine'] },
    { viewId: 'review', quickFilterIds: ['mine', 'mine'] },
    {
      viewId: 'review',
      quickFilterIds: Array.from({ length: 11 }, (_, index) => String(index)),
    },
    { viewId: 'review', quickFilterIds: ['bad/id'] },
    { sort: 'created_desc' as const },
    { formulaSort: { fieldId: 'score', direction: 'desc' as const } },
    { fieldIds: Array.from({ length: 85 }, (_, index) => String(index)) },
  ]) {
    await expect(
      list.query({ ...question, ...patch }, range, signal),
    ).rejects.toThrow('TRANSPORT_BODY')
  }
  expect(sent).toHaveLength(0)
})

it('separates a lost view or quick filter from ordinary query failures', async () => {
  const { list } = serve([])
  for (const [status, code, reason] of [
    [403, 'forbidden', 'VIEW_UNAVAILABLE'],
    [404, 'not_found', 'VIEW_UNAVAILABLE'],
    [400, 'view_quick_filter_not_found', 'VIEW_QUICK_FILTER_GONE'],
    [400, 'invalid_filter', 'TRANSPORT_HTTP_400'],
    [503, 'unavailable', 'TRANSPORT_HTTP_503'],
  ] as const) {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ code, message: '' }, { status })),
    )
    const current = { ...question, viewId: 'review', quickFilterIds: ['mine'] }
    await expect(list.query(current, range, signal)).rejects.toThrow(reason)
    await expect(list.locate(current, recordId, signal)).rejects.toThrow(reason)
    await expect(list.query(question, range, signal)).rejects.toThrow(
      'TRANSPORT_HTTP_' + String(status),
    )
  }
})

it('keeps invalid choices and dates out of a query', async () => {
  const { list, sent } = serve([])
  for (const filter of [
    { property: 'status', operator: 'any_of', value: 'open' },
    { property: 'status', operator: 'any_of', includeCurrentMember: true },
    {
      property: 'due_date',
      operator: 'within',
      relativeDate: { unit: 'week', from: 2, to: 1 },
    },
  ] as const) {
    await expect(
      list.query({ ...question, filter }, range, signal),
    ).rejects.toThrow('TRANSPORT_BODY')
  }
  expect(sent).toHaveLength(0)
})

it('refuses malformed rows before asking for capabilities', async () => {
  for (const invalid of [
    { createdAt: undefined },
    { statusName: undefined },
    { statusCategory: 'other' },
    { statusColor: 'violet' },
    { schedule: { estimateMinutes: -1 } },
    { schedule: { endDate: '2026-12-01' } },
    { sprintId: 'sprint' },
    { freeze: { at: 'yesterday' } },
    { termination: {} },
  ]) {
    const { list, sent } = serve([{ ...page, items: [{ ...row, ...invalid }] }])
    await expect(
      list.query(question, range, signal),
      Object.keys(invalid).join(),
    ).rejects.toThrow()
    expect(sent.map(({ path }) => path)).toEqual([query])
  }
})

it('does not publish stale, missing or mismatched rights and targets', async () => {
  for (const [name, answers] of [
    ['missing grant', [page, { ...rights, items: [] }]],
    ['former definition', [page, { ...rights, configRevision: 6 }]],
    [
      'other grant',
      [page, { ...rights, items: [{ ...grant, id: row.sprintId }] }],
    ],
    [
      'hidden item',
      [page, { ...rights, items: [{ ...grant, code: 'record_not_found' }] }],
    ],
    [
      'unknown action',
      [page, { ...rights, items: [{ ...grant, actions: ['edit'] }] }],
    ],
    [
      'missing fields',
      [page, { ...rights, items: [{ ...grant, writableFieldIds: undefined }] }],
    ],
    ['later definition', [page, rights, { ...moves, configRevision: 8 }]],
    [
      'other target',
      [page, rights, { ...moves, items: [{ ...step, id: row.sprintId }] }],
    ],
    [
      'moved item',
      [page, rights, { ...moves, items: [{ ...step, status: 'doing' }] }],
    ],
    [
      'no batch decision',
      [
        page,
        rights,
        { ...moves, items: [{ ...step, batchAllowed: undefined }] },
      ],
    ],
  ] as const) {
    const { list, sent } = serve(answers)
    await expect(list.query(question, range, signal), name).rejects.toThrow()
    expect(sent, name).toHaveLength(answers.length)
  }
})

it('cancels the window even when the server has already answered the query', async () => {
  for (const path of [capabilities, targets]) {
    const controller = new AbortController()
    const { list, sent } = serve([page, rights, moves], (current) => {
      if (current === path) controller.abort()
    })
    await expect(
      list.query(question, range, controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(sent.at(-1)?.path).toBe(path)
  }
})
