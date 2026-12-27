import { afterEach, expect, it, vi } from 'vitest'
import { connectAutomation } from '@aster/transport/automation'
import { recordId } from '../browser/records'

const api = connectAutomation(() => 'csrf')
const { signal } = new AbortController()
const params = { projectId: 'apollo', ruleId: 'reminder' }
const trigger = { eventType: 'work_item.created', typeId: 'story' }
const assign = {
  kind: 'set_assignees',
  assignees: { mode: 'add', kind: 'members', memberIds: ['maya'] },
}
const settings = {
  installationId: 'worker',
  name: 'Reminder',
  trigger,
  enabled: false,
  conditions: [{ fieldId: 'urgent', equals: true }],
  conditionMatch: 'all' as const,
  actions: [assign],
}
const plan = {
  localTime: '08:30',
  timeZone: 'UTC',
  frequency: 'month',
  every: 1,
  startDate: '2026-12-20',
  monthDay: -1,
}
const deadline = {
  source: 'node_planned_due',
  localTime: '08:30',
  timeZone: 'UTC',
  recurrence: {
    everyDays: 1,
    stopWhen: [{ fieldId: 'approved', equals: false }],
  },
}
const dated = {
  eventType: 'work_item.date_reached',
  typeId: 'story',
  workflowId: 'review',
  nodeIds: ['finish'],
  deadline,
}
const uneditable = [
  {
    ...settings,
    trigger: dated,
    actions: [
      { kind: 'set_fields', values: { rows: [{ cell: 'keep' }], done: null } },
      {
        kind: 'send_channel_message',
        channelId: recordId,
        notificationTemplate: { title: 'Due', paragraphs: ['Soon'] },
      },
    ],
  },
  {
    ...settings,
    trigger: {
      eventType: 'work_item.dwell_elapsed',
      typeId: 'story',
      statusId: 'open',
      dwell: { source: 'status', durationMinutes: 30 },
    },
  },
  {
    ...settings,
    trigger: {
      eventType: 'automation.collection_scheduled',
      typeId: 'story',
      collection: {
        ...plan,
        filters: [
          { kind: 'status', operator: 'in', statusIds: ['open'] },
          {
            kind: 'date_window',
            source: 'date_field',
            fieldId: 'due',
            fromDays: -2,
            toDays: 1,
          },
        ],
      },
    },
    conditions: [
      { property: 'assignee', operator: 'none_of', value: ['maya'] },
    ],
  },
  {
    ...settings,
    trigger: { eventType: 'automation.recurring_scheduled', schedule: plan },
    conditions: [],
    actions: [
      {
        kind: 'send_metric_digest',
        memberIds: ['maya'],
        charts: [
          { kind: 'metric_board', boardId: recordId, chartId: recordId },
        ],
      },
    ],
  },
]

afterEach(() => {
  vi.unstubAllGlobals()
})

it.each(uneditable)(
  'resumes $trigger.eventType without rewriting its nested payload',
  async (saved) => {
    const extra = {
      revision: 4,
      id: params.ruleId,
      projectId: params.projectId,
      updatedAt: '2026-12-21T11:50:00Z',
    }
    const sent: unknown[] = []
    vi.stubGlobal('fetch', (_address: string, init: RequestInit) => {
      if (typeof init.body === 'string') sent.push(JSON.parse(init.body))
      return Promise.resolve(
        Response.json({ ...saved, ...extra, enabled: init.method === 'PUT' }),
      )
    })
    const {
      name,
      installationId,
      trigger,
      conditions,
      conditionMatch,
      actions,
      revision,
    } = await api.getAutomationRule(params, signal)
    await api.putAutomationRule(params, {
      name,
      installationId,
      trigger,
      conditions,
      conditionMatch,
      actions,
      expectedRevision: revision,
      enabled: true,
    })
    expect(sent).toStrictEqual([
      { ...saved, expectedRevision: 4, enabled: true },
    ])
  },
)

it('rejects closed fields, ambiguous selectors, unknown values and invalid revisions', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const put = { ...settings, expectedRevision: 4 }
  for (const patch of [
    { trigger: { ...trigger, extra: true } },
    { trigger: { ...dated, nodeId: 'second' } },
    { trigger: { ...dated, deadline: { ...deadline, extra: true } } },
    { conditions: [{ fieldId: 'urgent', property: 'status', equals: true }] },
    { conditions: [{ fieldId: 'urgent', operator: 'is_set', equals: true }] },
    { conditions: [{ fieldId: 'urgent', operator: 'other', value: true }] },
    { actions: [] },
    { actions: Array.from({ length: 11 }, () => assign) },
    {
      actions: [
        {
          ...assign,
          assignees: { ...assign.assignees, memberIds: ['maya', 'maya'] },
        },
      ],
    },
    { actions: [{ kind: 'set_fields', values: { x: { extra: true } } }] },
    { actions: [{ kind: 'set_dates', dueDate: 'today+1000' }] },
    {
      actions: [
        {
          kind: 'send_notification',
          recipients: [{ kind: 'roles' }],
          notificationTemplate: { title: 'Hello' },
        },
      ],
    },
    { actions: [{ ...assign, extra: true }] },
    { actions: [{ kind: 'other' }] },
    { action: assign },
    { expectedRevision: -1 },
    { extra: true },
  ])
    await expect(
      api.putAutomationRule(params, { ...put, ...patch }),
    ).rejects.toThrow('TRANSPORT_BODY')
  await expect(
    api.previewAutomationRule(params, { eventId: 'e1', recordId }, signal),
  ).rejects.toThrow()
  await expect(api.pauseAutomationRule(params, 0)).rejects.toThrow()
  await expect(api.deleteAutomationRule(params, 0)).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
})

it('recognizes stale rule and configuration revisions without retrying', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const code of [
    'stale_revision',
    'stale_config_revision',
    'automation_template_already_activated',
  ])
    send.mockResolvedValueOnce(
      Response.json({ code, message: 'refused' }, { status: 409 }),
    )
  await expect(
    api.putAutomationRule(params, { ...settings, expectedRevision: 4 }),
  ).rejects.toMatchObject({ recovery: 'diff' })
  const activate = () =>
    api.activateProjectAutomationTemplate(
      { projectId: params.projectId, presetId: 'story' },
      { installationId: 'worker', expectedConfigRevision: 7 },
    )
  await expect(activate()).rejects.toMatchObject({ recovery: 'diff' })
  await expect(activate()).rejects.toMatchObject({ recovery: null })
  expect(send).toHaveBeenCalledTimes(3)
})
