import { afterEach, expect, it, vi } from 'vitest'
import { recordId } from '../browser/records'
import { openAutomation } from '../../apps/web/src/server/automation'
import {
  contextOf,
  formOf,
  inputOf,
} from '../../domains/project-settings/src/automation/model'
import {
  collectionIssue,
  validPlan,
} from '../../domains/project-settings/src/automation/plan'
import type {
  Rule,
  Step,
  Trigger,
} from '../../domains/project-settings/src/automation/port'
import { stepEntry } from '../../domains/project-settings/src/automation/registry'
import { channelIssue } from '../../domains/project-settings/src/automation/step-validation'
import {
  context,
  options,
  rule,
  definition,
  notice,
  dates,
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
const channel: Step = {
  kind: 'send_channel_message',
  channelId: 'chat',
  notificationTemplate: {
    title: 'Review',
    paragraphs: ['Week one', 'Week two'],
    fields: [
      { fieldId: 'owner', label: 'Team' },
      { fieldId: 'score', label: 'Points' },
    ],
  },
}
const digest: Step = {
  kind: 'send_metric_digest',
  memberIds: ['writer'],
  charts: [
    {
      kind: 'project_view',
      chartId: recordId,
      projectId: 'place',
      viewId: 'view',
    },
  ],
}
const digestRule: Rule = {
  ...rule,
  conditionMatch: 'all',
  actions: [digest],
  trigger: { eventType: 'automation.recurring_scheduled', schedule },
}
function saved(source: Rule) {
  const form = formOf(options, source)
  return form && inputOf(form, contextOf(options, form))
}

it.each([deadline, dwell, collection])(
  'saves $eventType with all flags, comparisons and both messages unchanged',
  (trigger) => {
    const source = {
      ...rule,
      trigger,
      conditions: [{ fieldId: 'score', operator: 'eq', value: 0 }] as const,
      actions: [dates, channel, notice],
    }
    const { id, revision, ...settings } = structuredClone(source)
    expect(saved(source)).toStrictEqual({
      ...settings,
      expectedRevision: revision,
    })
    expect(source).toStrictEqual({ id, revision, ...settings })
    expect(saved({ ...source, actions: [channel, channel] })).toBeUndefined()
    expect(saved({ ...source, actions: [notice, notice] })).toBeUndefined()
  },
)

it('allows only the original digest shape on an item-independent schedule', () => {
  const { id, revision, ...settings } = digestRule
  expect(saved(digestRule)).toStrictEqual({
    ...settings,
    expectedRevision: revision,
  })
  expect(id).toBe(rule.id)
  for (const change of [
    { actions: [channel] },
    { actions: [digest, dates] },
    { conditionMatch: 'any' as const },
    { conditions: [{ fieldId: 'score', equals: 1 }] },
    {
      actions: [
        { ...digest, charts: [{ ...digest.charts?.[0], other: true }] },
      ],
    },
    { actions: [{ ...digest, channelId: 'chat' }] },
    { trigger: dwell },
  ])
    expect(formOf(options, { ...digestRule, ...change })).toBeUndefined()
})

it('keeps a missing destination in the draft until explicitly replaced', () => {
  const source = { ...rule, actions: [channel] }
  const missing = { ...options, definition: { ...definition, channels: [] } }
  const form = formOf(missing, source)
  if (!form) throw Error('channel draft')
  const ctx = contextOf(missing, form)
  expect(form.rows[0]?.value).toStrictEqual(channel)
  expect(channelIssue(channel, ctx)).toBe('autoChannelGone')
  expect(inputOf(form, ctx)).toBeUndefined()
  expect(inputOf(form, contextOf(options, form))?.actions).toStrictEqual(
    source.actions,
  )
  expect(channelIssue({ kind: channel.kind }, context)).toBe(
    'thenChooseChannel',
  )
  expect(
    channelIssue(
      { ...channel, notificationTemplate: { title: 'X'.repeat(501) } },
      context,
    ),
  ).toBe('notifyLimit')
  const extra = { fieldId: 'owner', label: 'Who', hidden: true }
  expect(
    stepEntry(channel.kind)?.read(
      {
        ...channel,
        notificationTemplate: {
          title: 'Hello',
          fields: [extra],
        },
      },
      context,
    ),
  ).toBeUndefined()
})

it('counts structured filters and ordinary conditions together', () => {
  expect(collectionIssue(collection, 19)).toBeUndefined()
  expect(collectionIssue(collection, 20)).toBe('autoCollectionCount')
  expect(collectionIssue({ ...collection, collection: schedule }, 0)).toBe(
    'autoCollectionCount',
  )
  expect(
    validPlan({
      ...rule,
      trigger: collection,
      conditions: Array.from({ length: 20 }, () => ({
        fieldId: 'score',
        equals: 1,
      })),
    }),
  ).toBe(false)
})

it('counts rule name characters in Unicode code points', () => {
  const name = '🌐'.repeat(120)
  expect(saved({ ...digestRule, name })?.name).toBe(name)
  expect(saved({ ...digestRule, name: name + 'A' })).toBeUndefined()
})

afterEach(() => {
  vi.unstubAllGlobals()
})
it('keeps channel and digest refusals distinct from an obsolete revision', async () => {
  const api = openAutomation(
    {
      token: () => 'csrf',
      guard: (task) => task,
      checkRights: () => Promise.resolve(),
    },
    'apollo',
  )
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const input = saved(digestRule)
  if (!input) throw Error('digest')
  for (const [code, reason, status] of [
    ['automation_notification_channel_unavailable', 'channelGone', 400],
    ['metric_digest_recipient_unavailable', 'recipientLost', 400],
    ['stale_revision', 'stale', 409],
  ] as const) {
    send.mockResolvedValueOnce(
      Response.json({ code, message: 'detail' }, { status }),
    )
    expect(await api.put(rule.id, input)).toBe(reason)
  }
  expect(send).toHaveBeenCalledTimes(3)
})
