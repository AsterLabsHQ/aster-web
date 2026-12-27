import { expect, it } from 'vitest'
import {
  contextOf,
  formOf,
  inputOf,
} from '../../domains/project-settings/src/automation/model'
import type {
  Rule,
  Step,
  Trigger,
} from '../../domains/project-settings/src/automation/port'
import {
  ruleLine,
  stepEntries,
  stepEntry,
  stepLabel,
  triggerEntries,
  triggerEntry,
} from '../../domains/project-settings/src/automation/registry'
import { speak } from '../../packages/i18n/src/catalog'
import { loadTexts, type Locale } from '../../packages/i18n/src/index'
import type {
  Message,
  AutomationVariables as Variables,
} from '../../packages/i18n/src/texts/automation'
import type { Variables as Shared } from '../../packages/i18n/src/texts/shared'

import {
  statusFlow,
  definition,
  created,
  context,
  options,
  fields,
  dates,
  notice,
  rule,
} from './automation-examples'

async function words(locale: Locale) {
  const texts = await loadTexts(locale, () => Error('offline'))
  await texts.later.get('automation')?.()?.arriving
  return speak<Message, Shared & Variables>(texts.instance.t)
}

it('round trips all six item events, keeping optional selectors and the import choice', () => {
  const events: Trigger[] = [
    { ...created, includeImported: true },
    { eventType: 'work_item.updated', typeId: 'bug', fieldId: 'score' },
    { eventType: 'work_item.status_changed', typeId: 'bug', statusId: 'done' },
    { eventType: 'work_item.assignees_changed', typeId: 'bug' },
    {
      eventType: 'work_item.node_activated',
      typeId: 'bug',
      workflowId: 'review',
    },
    {
      eventType: 'work_item.node_completed',
      typeId: 'bug',
      workflowId: 'review',
      nodeId: 'check',
    },
  ]
  expect(triggerEntries.map(({ id }) => id)).toEqual([
    ...events.map(({ eventType }) => eventType),
    'work_item.date_reached',
    'work_item.dwell_elapsed',
    'automation.collection_scheduled',
    'automation.recurring_scheduled',
  ])
  for (const trigger of events) {
    const entry = triggerEntry(trigger.eventType)
    const draft = entry?.read(trigger, context)
    if (!draft || !entry) throw Error(trigger.eventType)
    expect(entry.start(context)).toEqual({
      typeId: 'bug',
      eventType: trigger.eventType,
    })
    expect(entry.problem(draft, context)).toBeUndefined()
    expect(entry.write(draft, context)).toStrictEqual(trigger)
    expect(entry.problem({ eventType: trigger.eventType }, context)).toBe(
      'whenChooseType',
    )
  }
})

it('round trips every step, rejecting unfinished drafts and converting typed numbers on save', () => {
  const actions: Step[] = [
    fields,
    {
      kind: 'transition_status',
      workflowId: 'track',
      fromStatusId: 'open',
      toStatusId: 'done',
    },
    dates,
    {
      kind: 'set_assignees',
      assignees: {
        kind: 'role',
        roleId: 'lead',
        mode: 'add',
        onlyIfUnassigned: true,
      },
    },
    {
      kind: 'create_record',
      typeId: 'bug',
      title: 'New issue',
      values: { score: 0 },
    },
    notice,
    {
      kind: 'send_channel_message',
      channelId: 'chat',
      notificationTemplate: { title: 'Hello' },
    },
  ]
  expect(stepEntries.map(({ id }) => id)).toEqual(
    actions.map(({ kind }) => kind),
  )
  for (const step of actions) {
    const entry = stepEntry(step.kind)
    const draft = entry?.read(step, context)
    if (!draft || !entry) throw Error(step.kind)
    expect(entry.problem(entry.start(context), context)).toBeDefined()
    expect(entry.problem(draft, context)).toBeUndefined()
    expect(entry.write(draft, context)).toStrictEqual(step)
  }
  const input = {
    kind: 'set_fields',
    values: { score: '3.50', owner: null },
  } as const
  expect(stepEntry(input.kind)?.write(input, context)).toEqual({
    kind: 'set_fields',
    values: { score: 3.5, owner: null },
  })
})

it('keeps the exact revision, enablement and chosen order when a rule is saved', () => {
  const form = formOf(options, rule)
  if (!form) throw Error('rule')
  const next = { ...form, rows: form.rows.toReversed() }
  expect(inputOf(next, contextOf(options, next))).toStrictEqual({
    expectedRevision: 8,
    enabled: false,
    installationId: 'runner',
    name: 'Triage',
    conditionMatch: 'any',
    conditions: [],
    trigger: created,
    actions: [dates, fields],
  })
  expect(inputOf({ ...form, rows: [] }, context)).toBeUndefined()
  const rows = Array.from({ length: 10 }, (_, i) => ({
    id: String(i),
    value: dates,
  }))
  expect(inputOf({ ...form, rows }, context)?.actions).toHaveLength(10)
  expect(
    inputOf({ ...form, rows: [...rows, ...form.rows] }, context),
  ).toBeUndefined()
})

it('explains each uneditable part and refuses to edit even when only a later step is unsupported', async () => {
  const t = await words('en')
  const extra = { title: 'Hello', hidden: true }
  const other: Rule = {
    ...rule,
    trigger: created,
    actions: [
      fields,
      {
        kind: 'send_channel_message',
        channelId: 'chat',
        notificationTemplate: extra,
      },
    ],
  }
  const saved = structuredClone(other)
  expect(ruleLine(t, definition, other)).toBe(
    'When a new Bug is created, set Owner, then send a message to Releases',
  )
  expect(formOf(options, other)).toBeUndefined()
  const unknown = { ...created, hidden: true }
  expect(formOf(options, { ...rule, trigger: unknown })).toBeUndefined()
  expect(
    formOf(options, {
      ...rule,
      actions: [{ kind: 'set_fields', values: { removed: 'keep' } }],
    }),
  ).toBeUndefined()
  expect(
    formOf(options, {
      ...rule,
      conditions: [{ fieldId: 'removed', equals: 1 }],
    }),
  ).toBeUndefined()
  expect(other).toStrictEqual(saved)
  expect(stepLabel(t, 'send_metric_digest')).toBe('Send a metrics digest')
})

it('reads a line in action order, including imports and names from the project', async () => {
  const t = await words('en')
  expect(ruleLine(t, definition, rule)).toBe(
    'When a new Bug is created, set Owner, then change the planned dates',
  )
  expect(
    ruleLine(t, definition, {
      trigger: { ...created, includeImported: true },
      actions: [notice],
    }),
  ).toBe('When someone creates or imports a Bug, send a notification')
  const zh = await words('zh-CN')
  expect(ruleLine(zh, definition, rule)).toBe(
    '创建“Bug”时，设置“Owner”，再更改计划日期',
  )
})

it('checks the application grant, human assignees, event restrictions and date boundaries', () => {
  const assign = stepEntry('set_assignees')
  const step: Step = {
    kind: 'set_assignees',
    assignees: { kind: 'members', memberIds: ['writer'], mode: 'replace' },
  }
  expect(assign?.problem(step, context)).toBeUndefined()
  expect(
    assign?.problem(step, { ...context, executor: { id: 'app', name: 'App' } }),
  ).toBe('assignGrant')
  expect(
    assign?.problem(step, {
      ...context,
      members: [
        { id: 'writer', name: 'Agent', kind: 'agent', disabled: false },
      ],
    }),
  ).toBe('assignPeople')
  const notify = stepEntry('send_notification')
  expect(
    notify?.problem(
      { ...notice, recipients: [{ kind: 'trigger_actor' }] },
      context,
    ),
  ).toBe('notifyTrigger')
  const change = stepEntry('set_dates')
  expect(change?.problem({ ...dates, startDate: 'today+4' }, context)).toBe(
    'dateOrder',
  )
  expect(
    change?.problem({ ...dates, dueDate: 'today-999' }, context),
  ).toBeUndefined()
  expect(change?.problem({ ...dates, dueDate: 'today-1000' }, context)).toBe(
    'daysLimit',
  )
  expect(change?.problem({ ...dates, dueDate: '2027-02-29' }, context)).toBe(
    'dateInvalid',
  )
})

it('uses the project’s default transitions only on a type without a named workflow', () => {
  const move = stepEntry('transition_status')
  const step: Step = {
    kind: 'transition_status',
    fromStatusId: 'open',
    toStatusId: 'done',
  }
  expect(move?.problem(step, context)).toBe('autoChooseMove')
  const defaults = [{ id: 'bug', workflow: statusFlow }]
  const types = definition.types.map((type) => ({ ...type, workflowIds: [] }))
  const project = { ...context, definition: { ...definition, types, defaults } }
  expect(move?.problem(step, project)).toBeUndefined()
  expect(
    move?.problem(
      { ...step, fromStatusId: 'done', toStatusId: 'open' },
      project,
    ),
  ).toBe('autoChooseMove')
})
