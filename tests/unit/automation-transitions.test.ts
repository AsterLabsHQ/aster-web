import { expect, it } from 'vitest'
import {
  formOf,
  inputOf,
} from '../../domains/project-settings/src/automation/model'
import { afterSteps } from '../../domains/project-settings/src/automation/plan'
import type {
  Step,
  Trigger,
} from '../../domains/project-settings/src/automation/port'
import { stepEntry } from '../../domains/project-settings/src/automation/registry'
import {
  canNotify,
  notificationIssue,
} from '../../domains/project-settings/src/automation/step-validation'
import {
  possibleMoves,
  transitionIssue,
} from '../../domains/project-settings/src/automation/transitions'
import {
  context,
  options,
  rule,
  definition,
  notice,
  statusFlow,
  fields,
} from './automation-examples'
const schedule = {
  frequency: 'week',
  every: 2,
  weekday: 1,
  localTime: '09:00',
  timeZone: 'Asia/Shanghai',
  startDate: '2026-12-21',
  endDate: '2027-01-31',
} as const
const deadline: Trigger = {
  eventType: 'work_item.date_reached',
  typeId: 'bug',
  deadline: {
    source: 'planned_due_date',
    localTime: '10:15',
    timeZone: 'UTC',
    offsetDays: 0,
    recurrence: {
      everyDays: 7,
      stopWhen: [{ fieldId: 'score', operator: 'eq', equals: 0 }],
    },
  },
}
const dwell: Trigger = {
  eventType: 'work_item.dwell_elapsed',
  typeId: 'bug',
  statusId: 'open',
  workflowId: 'track',
  dwell: { source: 'status', durationMinutes: 120 },
}
const collection: Trigger = {
  eventType: 'automation.collection_scheduled',
  typeId: 'bug',
  collection: {
    ...schedule,
    filters: [
      {
        kind: 'status',
        operator: 'in',
        statusIds: ['open'],
        workflowId: 'track',
      },
    ],
  },
}
it('limits scheduled notification audiences to available people and explicitly chosen human nodes', () => {
  for (const trigger of [deadline, dwell, collection]) {
    const ctx = { ...context, trigger }
    expect(canNotify('trigger_actor', ctx)).toBe(false)
    expect(canNotify('trigger_node_assignees', ctx)).toBe(false)
    expect(
      notificationIssue(
        {
          ...notice,
          recipients: [{ kind: 'record_assignees', addedOnly: true }],
        },
        ctx,
      ),
    ).toBe('notifyTrigger')
  }
  const trigger: Trigger = {
    eventType: 'work_item.dwell_elapsed',
    typeId: 'bug',
    workflowId: 'review',
    dwell: { source: 'node', durationMinutes: 45 },
  }
  expect(canNotify('trigger_node_assignees', { ...context, trigger })).toBe(
    false,
  )
  for (const selection of [{ nodeId: 'check' }, { nodeIds: ['check'] }]) {
    const ctx = { ...context, trigger: { ...trigger, ...selection } }
    expect(canNotify('trigger_node_assignees', ctx)).toBe(true)
    expect(stepEntry('transition_status')?.unavailable?.(ctx)).toBe(
      'moveNoNode',
    )
  }
})

it('restricts the first status change by filters and dwell, then chains moves in one workflow', () => {
  const move: Step = {
    kind: 'transition_status',
    workflowId: 'track',
    fromStatusId: 'open',
    toStatusId: 'done',
  }
  for (const trigger of [dwell, collection]) {
    const ctx = { ...context, trigger }
    expect(possibleMoves(ctx, 'track')).toEqual(statusFlow.transitions)
    expect(transitionIssue(move, ctx)).toBeUndefined()
    expect(possibleMoves({ ...ctx, previousMove: move }, 'track')).toEqual([])
    const form = formOf(options, { ...rule, trigger, actions: [move, move] })
    if (!form) throw Error('move')
    expect(inputOf(form, ctx)).toBeUndefined()
  }
  for (const filter of [
    {
      kind: 'status',
      operator: 'not_in',
      workflowId: 'track',
      statusIds: ['open'],
    },
    {
      kind: 'status',
      operator: 'in',
      workflowId: 'review',
      statusIds: ['open'],
    },
    { kind: 'active_node', workflowId: 'review', nodeIds: ['check'] },
    {
      kind: 'date_window',
      source: 'node_completed_date',
      fromDays: -1,
      toDays: 2,
      workflowId: 'review',
      nodeId: 'check',
    },
  ] as const) {
    const trigger = {
      ...collection,
      collection: { ...schedule, filters: [filter] },
    }
    expect(possibleMoves({ ...context, trigger }, 'track')).toEqual([])
  }
})

it('checks a transition form against the latest values set before the move', () => {
  const form = {
    id: 'finish',
    name: 'Finish',
    key: 'finish',
    typeId: 'bug',
    context: 'transition',
    fields: [
      { fieldId: 'owner', required: true },
      {
        fieldId: 'score',
        requiredWhen: { fieldId: 'owner', equals: 'Support' },
      },
    ],
  } as const
  const flow = {
    ...statusFlow,
    transitions: [{ from: 'open', to: 'done', formId: form.id }],
  }
  const ctx = {
    ...context,
    trigger: dwell,
    definition: { ...definition, forms: [form], workflows: [flow] },
  }
  const score: Step = { kind: 'set_fields', values: { score: 0 } }
  for (const steps of [
    [],
    [fields],
    [score],
    [fields, score, { kind: 'set_fields', values: { score: null } } as const],
    [score, { kind: 'set_fields', values: { owner: ' ' } } as const],
  ])
    expect(possibleMoves(afterSteps(ctx, steps), 'track')).toHaveLength(0)
  const ready = afterSteps(ctx, [fields, score])
  expect(possibleMoves(ready, 'track')).toEqual(flow.transitions)
  for (const patch of [
    { typeId: 'other' },
    { context: 'create' as const },
    { requiredRoleIds: ['manager'] },
  ])
    expect(
      possibleMoves(
        {
          ...ready,
          definition: { ...ctx.definition, forms: [{ ...form, ...patch }] },
        },
        'track',
      ),
    ).toHaveLength(0)
})
