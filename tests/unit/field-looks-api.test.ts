import { connectDefinition } from '@aster/transport/definition'
import { connectRecords } from '@aster/transport/records'
import { afterEach, expect, it, vi } from 'vitest'
import { openItem } from '../../apps/web/src/server/item'
import { record, recordForm, members, recordId } from '../browser/records'
import { openEdits } from '../../apps/web/src/server/records'

const signal = new AbortController().signal
const token = () => 'csrf'
const field = { id: 'qty', key: 'qty', name: 'Quantity', kind: 'number' }
const format = { unit: '📦'.repeat(16), grouping: true, decimals: 2 }
const choice = { id: 'one', label: 'One', color: 'brown' }
const workflow = {
  id: 'work',
  key: 'work',
  name: 'Work',
  initialStatusId: 'ready',
  transitions: [],
  statuses: [{ id: 'ready', name: 'Ready', category: 'todo', color: 'pink' }],
}
function draft(fields: object[], flow: object = workflow) {
  return {
    revision: 4,
    baseProjectRevision: 5,
    configuration: {
      fields,
      types: [],
      roles: [],
      forms: [],
      relations: [],
      workflows: [flow],
    },
  }
}
afterEach(() => {
  vi.unstubAllGlobals()
})

it('keeps metadata inside child options, formulas, and workflows when a draft goes back', async () => {
  const api = connectDefinition(token)
  const answer = draft(
    [
      {
        ...field,
        kind: 'formula',
        formula: { resultKind: 'number', expression: { kind: 'sum' } },
        numberFormat: format,
      },
      {
        id: 'rows',
        key: 'rows',
        name: 'Rows',
        kind: 'compound',
        children: [
          { ...field, numberFormat: format, meta: true },
          {
            id: 'pick',
            name: 'Pick',
            kind: 'select',
            options: [{ ...choice, info: { other: true } }],
          },
        ],
      },
    ],
    { ...workflow, other: 1 },
  )
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json(answer)))
  expect(await api.readDraft('project', signal)).toEqual(answer)
})

it('rejects invalid formats, colors and completion messages before sending a draft', async () => {
  const api = connectDefinition(token)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const fields = [
    ...[
      { decimals: 7 },
      { decimals: 1.5 },
      { decimals: -1 },
      { style: 'currency' },
      { grouping: 1 },
      { unit: 'kg\neach' },
      { unit: format.unit + 'X' },
      { currency: 'USD' },
    ].map((numberFormat) => ({ ...field, numberFormat })),
    {
      ...field,
      kind: 'formula',
      formula: { resultKind: 'text' },
      numberFormat: format,
    },
    { ...field, kind: 'text', numberFormat: format },
    { ...field, kind: 'select', options: [{ ...choice, color: 'mint' }] },
    { ...field, kind: 'compound', children: [{ ...field, kind: 'select' }] },
    { ...field, kind: 'compound', children: [{ ...field, options: [choice] }] },
  ]
  for (const bad of fields)
    await expect(api.saveDraft('project', draft([bad]))).rejects.toThrow(
      'TRANSPORT_BODY',
    )
  for (const bad of [
    { ...workflow, statuses: [{ ...workflow.statuses[0], color: 'mint' }] },
    {
      ...workflow,
      nodeFlow: {
        startNodeId: 'one',
        inProgressStatusId: 'ready',
        completedStatusId: 'ready',
        edges: [],
        nodes: [{ id: 'one', name: 'One', completionTips: 'x'.repeat(1001) }],
      },
    },
  ])
    await expect(api.saveDraft('project', draft([], bad))).rejects.toThrow(
      'TRANSPORT_BODY',
    )
  expect(fetch).not.toHaveBeenCalled()
})

const form = {
  configRevision: 2,
  canAssignRoles: false,
  requiredRoleIds: [],
  fields: [],
}
it('rejects invalid projected formats, routing conditions, and ambiguous create choices', async () => {
  const api = connectRecords(token)
  for (const part of [
    { fields: [{ ...field, readOnly: false, numberFormat: { decimals: 7 } }] },
    {
      workflowSelectionRules: [
        {
          id: 'r',
          workflowId: 'main',
          conditions: [{ fieldId: 'f', equals: null }],
        },
      ],
    },
    {
      businessLine: {
        options: [],
        createMode: 'required',
        directoryRevision: 2,
        defaultBusinessLineId: 'gone',
      },
    },
  ]) {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ ...form, ...part })),
    )
    await expect(
      api.readCreateForm({ projectId: 'project', typeId: 'story' }, signal),
    ).rejects.toThrow()
  }
  await expect(
    api.createRecord('project', 'key', {
      title: 'Work',
      typeId: 'story',
      expectedConfigRevision: 1,
      businessLineId: 'east',
      skipBusinessLineDefault: true,
      expectedBusinessLineDirectoryRevision: 2,
    }),
  ).rejects.toThrow('TRANSPORT_BODY')
})

it('loads the directory only for a line rule without a create policy', async () => {
  const api = openEdits({
    token,
    guard: (answer) => answer,
    checkRights: () => Promise.resolve(),
  })
  const rules = {
    workflowSelectionRules: [
      { id: 'r', workflowId: 'main', businessLineKey: 'store' },
    ],
  }
  const line = {
    id: 'east',
    name: 'East',
    position: 1,
    active: true,
    effectiveActive: true,
    routingKey: 'store',
  }
  const inactive = {
    ...line,
    id: 'west',
    active: false,
    effectiveActive: false,
  }
  const policy = { options: [], createMode: 'hidden', directoryRevision: 5 }
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(form))
    .mockResolvedValueOnce(
      Response.json({ ...form, ...rules, businessLine: policy }),
    )
    .mockResolvedValueOnce(Response.json({ ...form, ...rules }))
    .mockResolvedValueOnce(
      Response.json({ revision: 6, items: [line, inactive] }),
    )
  vi.stubGlobal('fetch', fetch)
  const read = () => api.readCreateForm('apollo', 'story', signal)
  expect((await read()).businessLine).toBeUndefined()
  expect((await read()).businessLine).toEqual(policy)
  expect((await read()).businessLine).toEqual({
    createMode: 'optional',
    directoryRevision: 6,
    assignmentOnly: true,
    options: [line],
  })
  expect(fetch).toHaveBeenCalledTimes(4)
})

it('reads status colors from the pinned workflow when a second workflow reuses an ID', async () => {
  const api = openItem({
    token,
    guard: (answer) => answer,
    checkRights: () => Promise.resolve(),
  })
  const published = (id: string, color: string) => ({
    id,
    initialStatusId: 'open',
    statuses: record.workflow.statuses.map((status) => ({ ...status, color })),
  })
  const review = published('review', 'pink')
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ ...record, workflowId: 'review', statusColor: 'brown' }),
    )
    .mockResolvedValueOnce(Response.json(recordForm))
    .mockResolvedValueOnce(Response.json({ items: members }))
    .mockResolvedValueOnce(
      Response.json({
        configRevision: 4,
        relations: [],
        types: [
          {
            id: record.typeId,
            key: record.typeId,
            name: 'Story',
            visibility: 'project',
            isTask: false,
            fields: [],
            workflows: [published('default', 'yellow'), review],
          },
        ],
      }),
    )
  vi.stubGlobal('fetch', fetch)
  const detail = await api.read({ projectId: 'apollo', recordId }, signal)
  expect(detail?.record.statusColor).toBe('brown')
  expect(detail?.publishedWorkflow).toEqual({
    id: 'review',
    statuses: review.statuses,
  })
  expect(fetch).toHaveBeenCalledTimes(4)
})
