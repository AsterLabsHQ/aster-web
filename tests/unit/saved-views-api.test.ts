import { connectPlaces } from '@aster/transport/places'
import { afterEach, expect, it, vi } from 'vitest'
import { openSavedViews } from '../../apps/web/src/server/saved-views'
import type { NewView } from '../../domains/work-items/src/records/view-types'
import { member, modules, projects, relations, types } from '../browser/session'

const base = '/open/v1/projects/apollo/views'
const { signal } = new AbortController()
const token = () => member.csrfToken
const project = 'apollo'
const revision = 'a'.repeat(64)
const lifecycleRevision = 'b'.repeat(64)
const draft = {
  typeId: 'story',
  visibility: 'shared',
  mode: 'list',
  name: 'Under review',
  search: 'launch',
  columns: ['title', 'area'],
  schedule: {
    layout: 'calendar',
    calendar: { startFieldId: 'start', endFieldId: 'end' },
    columns: [],
    showTasks: true,
    nodeFilter: { statuses: ['active'], scheduled: true },
    zoom: 'quarter',
    colorBy: { fieldId: 'area' },
  },
  groupBy: { property: 'assignee' },
  filter: {
    all: [
      { property: 'status', operator: 'any_of', value: ['doing'] },
      { fieldId: 'area', operator: 'is_set' },
    ],
  },
  fieldSorts: [{ property: 'created_at', direction: 'asc' }],
  quickFilters: [
    {
      id: 'mine',
      name: 'Mine',
      filter: {
        property: 'assignee',
        operator: 'any_of',
        includeCurrentMember: true,
      },
    },
  ],
} satisfies NewView
const view = {
  ...draft,
  id: 'review',
  revision,
  lifecycleRevision,
  descending: false,
  criteriaAudience: 'view_readers',
  accessMode: 'project',
  canQuery: true,
  canEdit: true,
  canReplaceCriteria: true,
  canDelete: true,
  canManageAccess: true,
}
const edit = { ...draft, name: 'To review', revision, replaceCriteria: true }
const api = openSavedViews({
  token,
  guard: (reply) => reply,
  checkRights: () => Promise.resolve(),
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function answer(body: unknown, status = 200) {
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json(body, { status })))
}

it('reads the visible settings and excludes business lines before they can be saved as lists', async () => {
  const visible = { ...view, accessMode: 'future_display_name' }
  const lines = { ...view, id: 'lines', businessLineFilter: { lineIds: ['a'] } }
  answer({ items: [{ ...visible, extra: 2 }, lines], extra: true })
  expect(await api.listSavedViews(project, signal)).toStrictEqual([visible])
  answer(lines)
  expect(await api.getSavedView(project, 'lines', signal)).toBeNull()
  answer({ ...visible, extra: 2 })
  expect(await api.getSavedView(project, 'review', signal)).toStrictEqual(
    visible,
  )
  await expect(api.getSavedView(project, 'other', signal)).rejects.toThrow(
    'VIEW_MISMATCH',
  )
  answer({ items: [visible, visible] })
  await expect(api.listSavedViews(project, signal)).rejects.toThrow()
})

it('keeps capability bits, saved criteria and closed schedule objects strict', async () => {
  for (const invalid of [
    { revision: '123' },
    { lifecycleRevision: 1 },
    { visibility: 'other' },
    { mode: 'other' },
    { scope: 'other' },
    { typeId: undefined },
    { criteriaAudience: 'other' },
    { accessMode: undefined },
    { accessMode: '' },
    { canManageAccess: undefined },
    { canQuery: 'yes' },
    { canEdit: null },
    { canDelete: 1 },
    { canReplaceCriteria: undefined },
    { stale: 0 },
    { columns: ['not/an/id'] },
    { fieldSorts: [{ direction: 'asc', property: 'title', fieldId: 'name' }] },
    { fieldSorts: [{ direction: 'ascending', fieldId: 'name' }] },
    { formulaSort: { fieldId: 'score', direction: 'asc' } },
    { schedule: { layout: 'grid' } },
    { schedule: { calendar: { endFieldId: 'day' } } },
    {
      schedule: {
        layout: 'table',
        calendar: { startFieldId: 'day', other: true },
      },
    },
    { schedule: { columns: ['title', 'title'] } },
    { schedule: { levels: [{ level: 2, columns: [] }] } },
    { schedule: { nodeFilter: { statuses: ['unknown'] } } },
    { schedule: { zoom: 'half-year' } },
    { schedule: { colorBy: { property: 'priority' } } },
    { groupBy: { fieldId: 'area', property: 'status' } },
    { groupFieldId: 'area' },
    { quickFilters: [{ ...draft.quickFilters[0], name: '' }] },
    { quickFilters: [{ ...draft.quickFilters[0], name: 'x'.repeat(61) }] },
    {
      quickFilters: [
        ...draft.quickFilters,
        { ...draft.quickFilters[0], id: 'also' },
      ],
    },
    {
      quickFilters: [
        ...draft.quickFilters,
        { ...draft.quickFilters[0], name: 'Also' },
      ],
    },
    { quickFilters: [{ ...draft.quickFilters[0], filter: { all: [] } }] },
    { filter: { any: [draft.filter], fieldId: 'area' } },
    { filter: { fieldId: 'area', operator: 'unknown' } },
    { filter: { fieldId: 'area', operator: 'is_set', value: 'extra' } },
    { filter: { all: [{ all: [{ all: [draft.filter] }] }] } },
    { filter: { all: Array.from({ length: 64 }, () => draft.filter.all[0]) } },
  ]) {
    answer({ items: [{ ...view, ...invalid }] })
    await expect(
      api.listSavedViews(project, signal),
      JSON.stringify(invalid),
    ).rejects.toThrow()
  }
})

it('writes only settings, with distinct update and deletion proofs and no idempotency key', async () => {
  const sent: object[] = []
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    const headers = new Headers(init.headers)
    expect(headers.get('X-CSRF-Token')).toBe(member.csrfToken)
    expect(headers.has('Idempotency-Key')).toBe(false)
    const body: unknown =
      typeof init.body === 'string' ? JSON.parse(init.body) : null
    sent.push({ method: init.method, path, body })
    if (init.method === 'DELETE')
      return Promise.resolve(new Response(null, { status: 204 }))
    return Promise.resolve(
      init.method === 'POST'
        ? Response.json(view, { status: 201 })
        : Response.json({ ...view, name: edit.name, revision: 'e'.repeat(64) }),
    )
  })
  expect(await api.createSavedView(project, draft)).toEqual(view)
  expect(await api.updateSavedView(project, 'review', edit)).toEqual({
    ...view,
    name: edit.name,
    revision: 'e'.repeat(64),
  })
  expect(
    await api.deleteSavedView(project, 'review', lifecycleRevision),
  ).toBeUndefined()
  expect(sent).toStrictEqual([
    { method: 'POST', path: base, body: draft },
    { method: 'PUT', path: base + '/review', body: edit },
    {
      method: 'DELETE',
      path: base + '/review?revision=' + lifecycleRevision,
      body: null,
    },
  ])
})

it('refuses invalid criteria, output-only properties and malformed preconditions before the network', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const malformed: readonly object[] = [
    { id: view.id },
    { canEdit: true },
    { visibility: 'shared', access: {} },
    { quickFilterIds: ['mine'] },
    { formulaSort: { fieldId: 'score', direction: 'desc' } },
    { scope: 'fixed' },
    { filter: { operator: 'lt' } },
    { name: '' },
    { schedule: { layout: 'other' } },
    { schedule: { zoom: 'hour' } },
    { groupFieldId: 'area' },
    { fieldSorts: [] },
    {
      quickFilters: Array.from({ length: 11 }, (_, index) => ({
        ...draft.quickFilters[0],
        id: String(index),
        name: String(index),
      })),
    },
  ]
  for (const patch of malformed) {
    const request = { ...draft, ...patch }
    expect(await api.createSavedView(project, request)).toBe('invalid')
    expect(
      await api.updateSavedView(project, view.id, { ...request, revision }),
    ).toBe('invalid')
  }
  expect(await api.createSavedView(project, edit)).toBe('invalid')
  expect(
    await api.updateSavedView(project, view.id, { ...edit, revision: '1' }),
  ).toBe('invalid')
  expect(await api.deleteSavedView(project, view.id, '1')).toBe('invalid')
  expect(send).not.toHaveBeenCalled()
})

it('offers another revision only after the server refuses this one as stale', async () => {
  for (const [status, code, refusal] of [
    [400, 'invalid_view', 'invalid'],
    [403, 'forbidden', 'forbidden'],
    [404, 'not_found', 'gone'],
    [409, 'stale_view_revision', 'stale'],
    [409, 'stale_revision', 'stale'],
    [409, 'unrecognized_conflict', 'failed'],
    [503, 'stale_view_revision', 'failed'],
  ] as const) {
    answer({ code, message: '' }, status)
    expect(await api.updateSavedView(project, view.id, edit)).toBe(refusal)
    expect(await api.deleteSavedView(project, view.id, lifecycleRevision)).toBe(
      refusal,
    )
    if (status === 403 || status === 404)
      expect(await api.getSavedView(project, view.id, signal)).toBeNull()
    else
      await expect(api.getSavedView(project, view.id, signal)).rejects.toThrow()
  }
})

it('passes only valid default view ids through the module projection', async () => {
  const workspace = { project: projects[0], role: 'viewer', types, relations }
  const places = connectPlaces(token)
  const withDefault = modules.map((entry) => ({
    ...entry,
    defaultViewId: view.id,
  }))
  answer({ ...workspace, modules: withDefault })
  expect((await places.readWorkspace(project, signal)).modules).toEqual(
    withDefault,
  )
  answer({
    ...workspace,
    modules: [{ ...modules[0], defaultViewId: 'bad/id' }],
  })
  await expect(places.readWorkspace(project, signal)).rejects.toThrow()
})

it('writes boards with a group and manual order, never with list schedule settings', async () => {
  const { schedule, groupBy: _by, ...rest } = draft
  const board = {
    ...rest,
    mode: 'board',
    groupFieldId: 'area',
    fieldSorts: [{ property: 'manual', direction: 'asc' }],
  } satisfies NewView
  const { schedule: _, groupBy: _shown, ...shown } = view
  const saved = { ...shown, ...board }
  answer(saved, 201)
  expect(await api.createSavedView(project, board)).toEqual(saved)
  answer(saved)
  expect(
    await api.updateSavedView(project, saved.id, { ...board, revision }),
  ).toEqual(saved)
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  expect(await api.createSavedView(project, { ...board, schedule })).toBe(
    'invalid',
  )
  expect(
    await api.createSavedView(project, { ...board, groupFieldId: 'bad/id' }),
  ).toBe('invalid')
  expect(send).not.toHaveBeenCalled()
})
