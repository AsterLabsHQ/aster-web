import { expect, it } from 'vitest'
import {
  contextOf,
  formOf,
  inputOf,
} from '../../domains/project-settings/src/automation/model'
import type {
  Rule,
  Trigger,
} from '../../domains/project-settings/src/automation/port'
import { triggerEntry } from '../../domains/project-settings/src/automation/registry'
import type {
  CollectionFilter,
  Schedule,
} from '../../domains/project-settings/src/automation/schedule'
import { validSchedule } from '../../domains/project-settings/src/automation/schedule-validation'
import {
  context,
  definition,
  options,
  rule,
  statusFlow,
  clock,
  day,
  monday,
  date,
  due,
  dwell,
  node,
  collection,
  fixed,
} from './automation-examples'

function send(saved: Rule) {
  const form = formOf(options, saved)
  return form && inputOf(form, contextOf(options, form))
}

function roundTrip(saved: Rule) {
  const {
    id: _id,
    revision: expectedRevision,
    ...rest
  } = structuredClone(saved)
  expect(send(saved)).toStrictEqual({ ...rest, expectedRevision })
}

function issue(trigger: Trigger) {
  const entry = triggerEntry(trigger.eventType)
  if (!entry) throw Error(trigger.eventType)
  return entry.problem(trigger, { ...context, trigger })
}

it('retains missing and explicit date offsets, both node selectors and stop comparisons', () => {
  const recurrence = {
    everyDays: 365,
    stopWhen: [
      { fieldId: 'score', equals: 0 },
      { fieldId: 'owner', operator: 'eq', value: 'Sam' },
    ],
  } as const
  const deadline = {
    ...clock,
    source: 'node_planned_due',
    offsetDays: -365,
    recurrence,
  } as const
  const nodes = { ...date, deadline, workflowId: 'review' }
  for (const trigger of [
    date,
    { ...date, deadline: { ...due, offsetDays: 0 } },
    nodes,
    { ...nodes, nodeId: 'check' },
    { ...nodes, nodeIds: ['check'] },
  ]) {
    roundTrip({ ...rule, trigger })
  }
  const typed = {
    ...due,
    offsetDays: 365,
    recurrence: {
      everyDays: 1,
      stopWhen: [{ fieldId: 'score', equals: '3.50' }],
    },
  }
  const form = formOf(options, { ...rule, trigger: date })
  if (!form) throw Error('date rule')
  const next = { ...form, trigger: { ...date, deadline: typed } }
  expect(
    inputOf(next, contextOf(options, next))?.trigger.deadline?.recurrence
      ?.stopWhen,
  ).toStrictEqual([{ fieldId: 'score', equals: 3.5 }])
})

it('requires public stored dates and validates deadlines, repeats and stop clauses before sending', () => {
  const trigger = {
    ...date,
    fieldId: 'date',
    deadline: { ...clock, source: 'date_field' },
  } as const
  const fields = [
    { id: 'date', key: 'date', name: 'Launch', kind: 'date' },
  ] as const
  const entry = triggerEntry(trigger.eventType)
  for (const privateField of [false, true]) {
    const fieldBindings = [
      { fieldId: 'date', ...(privateField && { readRoleIds: ['lead'] }) },
    ]
    const types = definition.types.map((type) => ({ ...type, fieldBindings }))
    const source = {
      ...context,
      trigger,
      definition: { ...definition, types, fields },
    }
    expect(entry?.problem(trigger, source)).toBe(
      privateField ? 'whenReview' : undefined,
    )
  }
  for (const deadline of [
    { ...due, offsetDays: -366 },
    { ...due, offsetDays: 366 },
    { ...due, localTime: '9:00' },
    { ...due, timeZone: '' },
    { ...due, recurrence: { everyDays: 366 } },
    { ...due, recurrence: { everyDays: 0 } },
    { ...due, recurrence: { everyDays: 2, stopWhen: [] } },
    {
      ...due,
      recurrence: {
        everyDays: 2,
        stopWhen: Array.from({ length: 21 }, () => ({
          fieldId: 'score',
          equals: 1,
        })),
      },
    },
  ])
    expect(issue({ ...date, deadline })).toBeDefined()
})

it('limits status dwell to unfinished statuses outside node workflows and binds nodes to one workflow', () => {
  const onNode = {
    eventType: dwell.eventType,
    typeId: 'bug',
    dwell: node,
    workflowId: 'review',
  }
  for (const trigger of [
    dwell,
    { ...dwell, workflowId: 'track' },
    onNode,
    { ...onNode, nodeIds: ['check'] },
    { ...onNode, dwell: { ...node, durationMinutes: 525600 }, nodeId: 'check' },
  ])
    roundTrip({ ...rule, trigger })
  for (const trigger of [
    { ...dwell, statusId: 'done' },
    { ...dwell, workflowId: 'review' },
    { ...onNode, workflowId: 'track' },
    { ...onNode, nodeIds: ['removed'] },
    { ...onNode, nodeIds: ['check', 'check'] },
    ...[0, 525601, 1.5].map((durationMinutes) => ({
      ...onNode,
      dwell: { ...node, durationMinutes },
    })),
  ])
    expect(issue(trigger)).toBeDefined()
})

it('checks the ISO week, last day of the month, interval, calendar bounds and wall clock', () => {
  const last = { ...day, frequency: 'month', monthDay: -1 } as const
  for (const schedule of [
    monday,
    { ...day, endDate: day.startDate },
    { ...monday, every: 365, weekday: 7 },
    last,
    { ...last, monthDay: 31 },
  ]) {
    const trigger = {
      eventType: 'automation.recurring_scheduled',
      schedule,
    } as const
    roundTrip({ ...rule, trigger, conditionMatch: 'all', actions: [fixed] })
  }
  const invalid: Schedule[] = [
    { ...day, startDate: '2027-02-29' },
    { ...day, endDate: '2028-02-28' },
    { ...day, every: 366 },
    { ...day, localTime: '24:00' },
    { ...day, weekday: 1 },
    { ...day, timeZone: 'One Two' },
    { ...monday, weekday: 0 },
    { ...monday, weekday: 8 },
    { ...last, monthDay: 0 },
    { ...last, monthDay: 32 },
  ]
  expect(invalid.filter(validSchedule)).toEqual([])
})

const categories = {
  kind: 'status_category',
  operator: 'not_in',
  categories: ['done', 'in_progress'],
} as const
const status = { kind: 'status', operator: 'in', statusIds: ['open'] } as const
const window = {
  kind: 'date_window',
  source: 'node_completed_date',
  workflowId: 'review',
  nodeId: 'check',
  fromDays: -365,
  toDays: 365,
} as const

it('keeps structured filters in order and combines them with rule conditions', () => {
  const filters: CollectionFilter[] = [
    categories,
    window,
    { ...status, workflowId: 'track' },
    { kind: 'active_node', workflowId: 'review', nodeIds: ['check'] },
    { kind: 'workflow_node', workflowId: 'review', nodeIds: ['check'] },
  ]
  const conditions = [{ fieldId: 'score', equals: 0 }]
  for (const settings of [day, { ...day, filters: [] }, { ...monday, filters }])
    roundTrip({
      ...rule,
      conditions,
      trigger: { ...collection, collection: settings },
    })
  const limit = Array.from({ length: 20 }, () => categories)
  const trigger = { ...collection, collection: { ...day, filters: limit } }
  roundTrip({ ...rule, trigger })
  expect(send({ ...rule, trigger, conditions })).toBeUndefined()
  expect(
    send({ ...rule, trigger: { ...collection, collection: day } }),
  ).toBeUndefined()
})

it('checks default and bound workflow filters and inclusive date windows', () => {
  const trigger = { ...collection, collection: { ...day, filters: [status] } }
  const types = definition.types.map((type) => ({ ...type, workflowIds: [] }))
  const defaults = [{ id: 'bug', workflow: statusFlow }]
  const source = {
    ...context,
    trigger,
    definition: { ...definition, types, defaults },
  }
  expect(
    triggerEntry(trigger.eventType)?.problem(trigger, source),
  ).toBeUndefined()
  for (const filter of [
    status,
    { ...status, workflowId: 'track', statusIds: ['missing'] },
    { ...window, fromDays: 1, toDays: 0 },
    { ...window, workflowId: 'track' },
    { ...window, toDays: 366 },
    { ...window, nodeId: 'unknown' },
  ])
    expect(
      issue({ ...collection, collection: { ...day, filters: [filter] } }),
    ).toBe('planReviewFilters')
})

it('keeps unfamiliar keys at each level out of the editor', () => {
  const extra = { future: true }
  const stopWhen = [{ fieldId: 'score', equals: 4, ...extra }]
  const unknown: Trigger[] = [
    { ...date, ...extra },
    { ...date, deadline: { ...due, ...extra } },
    { ...date, deadline: { ...due, recurrence: { everyDays: 1, ...extra } } },
    { ...date, deadline: { ...due, recurrence: { everyDays: 1, stopWhen } } },
    { ...dwell, dwell: { ...dwell.dwell, ...extra } },
    {
      ...collection,
      collection: { ...day, filters: [{ ...window, ...extra }] },
    },
    { ...collection, collection: { ...day, filters: [categories], ...extra } },
    {
      eventType: 'automation.recurring_scheduled',
      schedule: { ...day, ...extra },
    },
  ]
  for (const trigger of unknown)
    expect(
      triggerEntry(trigger.eventType)?.read(trigger, { ...context, trigger }),
    ).toBeUndefined()
})
