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
    return Promise.resolve(
      answer instanceof Response ? answer : Response.json(answer),
    )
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

it('counts the same visible set once without a projection, paging or extra requests', async () => {
  const answer = {
    configRevision,
    total: 4,
    unreadable: 1,
    viewRevision: 'd'.repeat(64),
    groups: [
      { key: 'Needs review', count: 2 },
      { key: 'Assigned', count: 2 },
      { count: 1 },
    ],
  }
  const { list, sent } = serve([{ ...answer, extra: true }])
  const saved = {
    ...question,
    viewId: 'todo',
    quickFilterIds: ['mine'],
    fieldIds: ['summary'],
    sorts: [{ property: 'manual' as const, direction: 'asc' as const }],
  }
  const groupBy = { fieldId: 'tags' }
  expect(await list.group(saved, { groupBy }, signal)).toStrictEqual(answer)
  expect(sent).toStrictEqual([
    {
      path: base + ':group',
      body: {
        query: {
          typeIds: ['task'],
          viewId: 'todo',
          quickFilterIds: ['mine'],
          filter: question.filter,
          search: question.search,
          fieldSorts: saved.sorts,
        },
        groupBy,
      },
    },
  ])
})

it('requires complete, unique group counts and a pinned status identity', async () => {
  const status = {
    key: 'old',
    count: 2,
    statusName: 'Closed',
    statusCategory: 'done',
    statusColor: 'teal',
  }
  const grouped = { configRevision, total: 2, unreadable: 0, groups: [status] }
  const readStatus = (value: object) =>
    serve([value]).list.group(
      question,
      { groupBy: { property: 'status' } },
      signal,
    )
  expect(await readStatus(grouped)).toEqual(grouped)
  const newHue = {
    ...grouped,
    groups: [{ ...status, statusColor: 'future_hue' }],
  }
  await expect(readStatus(newHue)).rejects.toThrow()
  for (const wrong of [
    { total: 3 },
    { total: 1 },
    { unreadable: -1 },
    { unreadable: 1 },
    { hasMore: true },
    { hasMore: 'no' },
    { viewRevision: 1 },
    {
      groups: [
        { ...status, count: 1 },
        { ...status, count: 1 },
      ],
    },
    { groups: [{ ...status, count: 0 }] },
    { groups: [{ ...status, key: undefined }] },
    { groups: [{ ...status, statusName: undefined }] },
    { groups: [{ ...status, statusCategory: 'unknown' }] },
    { groups: [{ ...status, statusColor: 1 }] },
  ])
    await expect(readStatus({ ...grouped, ...wrong })).rejects.toThrow()
  const { list, sent } = serve([])
  await expect(
    list.group(question, { groupBy: { fieldId: 'invalid/field' } }, signal),
  ).rejects.toThrow('TRANSPORT_BODY')
  expect(sent).toHaveLength(0)
})

it('uses one target read for the whole board window, including nodes with no status grant', async () => {
  const nodeId = row.sprintId
  const next = { ...row, id: nodeId }
  const targetsOfRow = [
    {
      status: 'doing',
      allowed: true,
      hasForm: true,
      requiresForm: true,
      willArchive: true,
    },
    {
      status: 'done',
      allowed: false,
      code: 'forbidden',
      message: 'Step blocked',
    },
  ]
  const { list, sent } = serve([
    { ...page, items: [row, next], total: 2 },
    {
      ...rights,
      items: [grant, { id: nodeId, actions: [], writableFieldIds: [] }],
    },
    {
      ...moves,
      items: [
        { ...step, targets: targetsOfRow },
        {
          id: nodeId,
          status: next.status,
          batchAllowed: false,
          targets: [],
          code: 'record_uses_node_flow',
        },
      ],
    },
  ])
  const result = await list.query(
    question,
    { offset: 0, limit: 100, forBoard: true },
    signal,
  )
  expect(sent.map(({ path }) => path)).toEqual([query, capabilities, targets])
  expect(sent[0]?.body).not.toHaveProperty('forBoard')
  expect(sent[2]?.body).toEqual({ recordIds: [recordId, nodeId] })
  expect(result.items[0]?.targets).toStrictEqual(targetsOfRow)
  expect(result.items[1]).toMatchObject({
    hasNodeFlow: true,
    batchAllowed: false,
    targets: [],
  })
})

it('sends one rank command in selection order and reports a stale anchor without retry', async () => {
  const place = { beforeId: row.sprintId }
  const ids = ['01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92', recordId]
  const { list, sent } = serve([
    new Response(null, { status: 204 }),
    Response.json(
      { code: 'stale_record_placement', message: '' },
      { status: 409 },
    ),
    Response.json(
      { code: 'stale_record_placement', message: '' },
      { status: 503 },
    ),
  ])
  for (const invalid of [
    [],
    [recordId, recordId],
    [place.beforeId],
    ['bad/id'],
  ])
    expect(await list.rank('apollo', invalid, place)).toBe('invalid')
  expect(sent).toHaveLength(0)
  expect(await list.rank('apollo', ids, place)).toBeUndefined()
  const after = { afterId: row.sprintId }
  expect(await list.rank('apollo', ids, after)).toBe('placement')
  expect(await list.rank('apollo', ids, after)).toBe('failed')
  expect(sent).toStrictEqual(
    [place, after, after].map((placement) => ({
      path: base + ':rank',
      body: { recordIds: ids, placement },
    })),
  )
})

it('binds form answers, archive consent and placement to the same confirmed batch', async () => {
  const { revision } = row
  const move = {
    recordId,
    revision,
    change: { status: 'done', transitionValues: { note: 'Final' } },
  }
  const placement = { afterId: row.sprintId }
  const preview = {
    configRevision,
    canApply: true,
    previewHash: 'a'.repeat(64),
    items: [{ id: recordId, allowed: true, willArchive: true }],
  }
  const items = [{ id: recordId, revision: 'b'.repeat(64) }]
  const { list, sent } = serve([preview, preview, { configRevision, items }])
  const change = (archiveIds?: readonly string[]) =>
    list.changeAll('apollo', configRevision, [move], placement, archiveIds)
  expect(await change()).toBe('invalid')
  expect(sent).toHaveLength(1)
  expect(await change([recordId])).toEqual(items)
  const body = {
    expectedConfigRevision: configRevision,
    items: [{ id: recordId, revision, ...move.change }],
    placement,
  }
  const path = base + '/batch-transition:'
  expect(sent).toStrictEqual([
    { path: path + 'preview', body },
    { path: path + 'preview', body },
    {
      path: path + 'apply',
      body: { ...body, previewHash: preview.previewHash },
    },
  ])
  expect(
    await list.changeAll('apollo', configRevision, [move], {
      beforeId: recordId,
    }),
  ).toBe('invalid')
  expect(
    await list.changeAll(
      'apollo',
      configRevision,
      [{ ...move, change: { title: 'New' } }],
      placement,
    ),
  ).toBe('invalid')
  expect(sent).toHaveLength(3)
})

it('takes lanes only when their cells add up', async () => {
  const status = (key: string, count: number) => ({
    key,
    count,
    statusName: key,
    statusCategory: 'todo',
  })
  // One item has two people, and the person of another one is hidden.
  const answer = {
    configRevision,
    total: 4,
    unreadable: 1,
    groups: [status('open', 3), status('doing', 1)],
    swimlanes: [
      { key: 'liam', count: 2 },
      { key: 'maya', count: 1 },
      { count: 1 },
    ],
    cells: [
      { statusId: 'open', laneKey: 'liam', count: 1 },
      { statusId: 'open', laneKey: 'maya', count: 1 },
      { statusId: 'open', count: 1 },
      { statusId: 'doing', laneKey: 'liam', count: 1 },
    ],
  }
  const grouping = {
    groupBy: { property: 'status' as const },
    swimlaneBy: { property: 'assignee' as const },
  }
  const read = (value: object) => serve([value])
  const { list, sent } = read(answer)
  expect(await list.group(question, grouping, signal)).toEqual(answer)
  expect(sent[0]?.body).toMatchObject(grouping)
  const [first, ...others] = answer.cells
  for (const wrong of [
    { swimlanes: undefined },
    { cells: undefined },
    { cells: others },
    { cells: [...answer.cells, first] },
    { cells: [{ ...first, laneKey: 'noor' }, ...others] },
    { cells: [{ ...first, statusId: 'closed' }, ...others] },
    { swimlanes: answer.swimlanes.toReversed() },
    { unreadable: 0, total: 5 },
  ])
    await expect(
      read({ ...answer, ...wrong }).list.group(question, grouping, signal),
    ).rejects.toThrow()
  await expect(
    read(answer).list.group(
      question,
      { ...grouping, groupBy: { property: 'type' } },
      signal,
    ),
  ).rejects.toThrow('TRANSPORT_BODY')
})
