import { expect, test } from 'vitest'
import {
  groupsOf,
  outdated,
  workflowFor,
} from '../../domains/work-items/src/bulk/workflow/groups'
import { planOf } from '../../domains/work-items/src/bulk/workflow/input'
import {
  textValue,
  type FieldValues,
} from '../../domains/work-items/src/values'
import {
  approval,
  back,
  close,
  confirm,
  nodeRow,
  request,
  review,
  row,
  story,
  workflow,
} from './bulk-workflow-fixtures'

test('only an unambiguous current workflow is known from the list alone', () => {
  const first = { id: 'a', statuses: workflow.statuses }
  const another = { id: 'b', statuses: workflow.statuses.slice(0, 2) }
  expect(workflowFor(row('one'), [first, another])).toEqual(first)
  expect(
    workflowFor(row('shared', { targets: [review] }), [first, another]),
  ).toBeUndefined()
  expect(
    workflowFor(row('old', { hasNewWorkflowVersion: true }), [first]),
  ).toBeUndefined()
})

test('a status must be available on every row in the workflow, even after a new reading', () => {
  const first = row('a')
  const groups = groupsOf(
    'status',
    [
      { row: first },
      { row: row('b', { targets: [{ ...review, allowed: false }, close] }) },
    ],
    story,
    'me',
    [],
  )
  expect([...(groups[0]?.actions.keys() ?? [])]).toEqual(['closed'])
  const choices = new Map(groups.map((group) => [group.key, 'closed']))
  expect(request(planOf(groups, choices))).toEqual({
    action: 'status',
    expectedConfigRevision: 17,
    items: [
      { id: 'a', revision: 'revision-a', status: 'closed' },
      { id: 'b', revision: 'revision-b', status: 'closed' },
    ],
  })
  const refreshed = groupsOf(
    'status',
    [{ row: first }, { row: row('b', { targets: [review] }) }],
    story,
    'me',
    [],
  )
  expect(request(planOf(refreshed, choices))).toBeUndefined()
})

test('Mark done keeps completed, forbidden and node rows separate and uses each pinned workflow', () => {
  const old = row('old', {
    typeId: 'bug',
    hasNewWorkflowVersion: true,
    targets: [{ status: 'fixed', allowed: true, willArchive: true }],
  })
  const groups = groupsOf(
    'done',
    [
      { row: row('today') },
      {
        row: old,
        record: {
          ...old,
          workflowId: 'support',
          workflow: {
            statuses: [{ id: 'fixed', name: 'Fixed', category: 'done' }],
            transitions: [{ from: 'open', to: 'fixed' }],
          },
        },
      },
      { row: row('finished', { statusCategory: 'done', status: 'retired' }) },
      { row: row('blocked', { batchAllowed: false }) },
      { row: row('node', { hasNodeFlow: true }) },
    ],
    story,
    'me',
    [
      {
        id: 'bug',
        name: 'Bug',
        workflows: [
          { id: 'support', name: 'Support', statuses: workflow.statuses },
        ],
      },
    ],
  )
  expect(groups.map((group) => group.stays)).toEqual([
    undefined,
    undefined,
    'bulkFlowDone',
    'bulkFlowDenied',
    'bulkFlowNodeOnly',
  ])
  expect(groups[1]).toMatchObject({ typeName: 'Bug', workflow: 'Support' })
  const plan = planOf(groups, new Map())
  expect(plan.steps[1]).toMatchObject({ label: 'Fixed', archive: true })
  expect(request(plan)).toMatchObject({
    items: [
      { id: 'today', status: 'closed' },
      { id: 'old', status: 'fixed' },
    ],
  })
})

test('one shared transition form sends only the new answers and keeps blank fields unchanged', () => {
  const form = {
    name: 'Resolution',
    fields: [
      { id: 'note', name: 'Note', kind: 'text', required: true },
      { id: 'memo', name: 'Memo', kind: 'text' },
    ],
  } as const
  const items = ['a', 'b'].map((id) => {
    const one = row(id, { targets: [{ ...close, hasForm: true }] })
    return {
      row: one,
      record: {
        ...one,
        workflow,
        values: { memo: id },
        flowTransitions: [{ from: 'open', to: 'closed', form }],
      },
    }
  })
  const plan = planOf(groupsOf('done', items, story, 'me', []), new Map())
  expect(plan.forms).toHaveLength(1)
  const [note, memo] = plan.forms[0]?.fields ?? []
  if (!note || !memo) throw new Error('FORM_NOT_READ')
  expect(note.required).toBe(true)
  const values: FieldValues = new Map([
    [note.id, textValue('Resolved')],
    [memo.id, undefined],
  ])
  const transitionValues = { note: 'Resolved' }
  expect(request(plan, values)).toMatchObject({
    items: [
      { id: 'a', transitionValues },
      { id: 'b', transitionValues },
    ],
  })
  expect(items.map((item) => item.record.values)).toEqual([
    { memo: 'a' },
    { memo: 'b' },
  ])
})

test('return matches both nodes and requires an explanation, preserving every attempt and submission revision', () => {
  const groups = groupsOf(
    'node',
    [
      { row: nodeRow('a', [back, confirm]) },
      {
        row: nodeRow('b', [
          { ...confirm, requiresConclusion: true },
          { ...back, returnTo: { id: 'draft', name: 'Draft' } },
          { ...back, attempt: 4, revision: 'new' },
        ]),
      },
    ],
    story,
    'me',
    [],
  )
  const plan = planOf(groups, new Map())
  expect(groups[0]?.conclusion).toBe(true)
  const key = plan.selected[0]?.reasonKey
  if (key === undefined) throw new Error('RETURN_UNAVAILABLE')
  const send = (text: string) =>
    request(plan, new Map(), new Map([[key, text]]))
  expect(send(' ')).toBeUndefined()
  expect(send('a'.repeat(1001))).toBeUndefined()
  const shared = {
    nodeId: 'review',
    action: 'return',
    targetNodeId: 'design',
    reason: 'Try again',
  }
  expect(send(' Try again ')).toEqual({
    action: 'node',
    expectedConfigRevision: 17,
    items: [
      { ...shared, id: 'a', revision: 'submission', attempt: 3 },
      { ...shared, id: 'b', revision: 'new', attempt: 4 },
    ],
  })
})

test('a changed item or node attempt makes its earlier selection stale', () => {
  const item = approval('a', false)
  expect(outdated(item)).toBe(false)
  expect(
    outdated({ ...item, record: { ...item.record, revision: 'other' } }),
  ).toBe(true)
  expect(outdated({ ...item, record: null })).toBe(true)
  const nodes = item.flow.nodes.map((state) => ({ ...state, attempt: 4 }))
  expect(outdated({ ...item, flow: { ...item.flow, nodes } })).toBe(true)
})

test('only a final confirmation supplies the visible completion fields', () => {
  const items = [approval('a', true), approval('b', false)]
  const plan = planOf(groupsOf('node', items, story, 'me', []), new Map())
  expect(plan.forms[0]?.fields.map((field) => field.name)).toEqual(['Note'])
  const field = plan.forms[0]?.fields[0]
  if (!field) throw new Error('FORM_NOT_READ')
  const shared = {
    nodeId: 'review',
    action: 'confirm',
    revision: 'submission',
    attempt: 3,
  }
  expect(request(plan, new Map([[field.id, textValue('Ready')]]))).toEqual({
    action: 'node',
    expectedConfigRevision: 17,
    items: [
      { ...shared, id: 'a' },
      { ...shared, id: 'b', values: { note: 'Ready' } },
    ],
  })
})

test('a confirmation that ends the node shows its message, with or without a form', () => {
  const told = (id: string, waits: boolean, hasForm: boolean) => {
    const item = approval(id, waits)
    const definitions = item.flow.definitions.map((definition) => ({
      ...definition,
      completionTips: 'Tell the release team first',
    }))
    return {
      ...item,
      row: nodeRow(id, [{ ...confirm, hasForm }]),
      flow: { ...item.flow, definitions },
    }
  }
  const items = [
    told('last', false, false),
    told('form', false, true),
    told('early', true, false),
  ]
  const { steps } = planOf(groupsOf('node', items, story, 'me', []), new Map())
  expect(steps.map((step) => step.tip)).toEqual([
    'Tell the release team first',
    'Tell the release team first',
    undefined,
  ])
})
