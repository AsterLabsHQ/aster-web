import { connectAutomation } from '@aster/transport/automation'
import { afterEach, expect, it, vi } from 'vitest'
import { openAutomation } from '../../apps/web/src/server/automation'
import { timeOf } from '../../domains/project-settings/src/automation/time'
import { speak } from '../../packages/i18n/src/catalog'
import { loadTexts } from '../../packages/i18n/src/index'
import type {
  Message,
  AutomationVariables as Variables,
} from '../../packages/i18n/src/texts/automation'
import type { Variables as Shared } from '../../packages/i18n/src/texts/shared'
import { recordId } from '../browser/records'
import { rule } from './automation-examples'

const api = openAutomation(
  {
    guard: (answer) => answer,
    token: () => 'csrf',
    checkRights: () => Promise.resolve(),
  },
  'apollo',
)
const { signal } = new AbortController()
const result = {
  ruleId: rule.id,
  ruleRevision: rule.revision,
  status: 'would_apply',
  scheduledFor: '2026-12-21T01:00:00Z',
}
const item = {
  ...result,
  actionKind: 'send_channel_message',
  sourceRecordId: recordId,
  sourceNodeId: 'check',
  sourceNodeAttempt: 1,
}
const digest = { ...result, actionKind: 'send_metric_digest' }

afterEach(() => {
  vi.unstubAllGlobals()
})

it('trials the selected item or the digest without requesting an event', async () => {
  const send = vi
    .fn<(url: string, init: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json(item))
    .mockResolvedValueOnce(Response.json(digest))
  vi.stubGlobal('fetch', send)
  const selection = { recordId, nodeId: 'check' }
  expect(await api.preview(rule, selection, signal)).toEqual(item)
  expect(
    await api.preview(rule, 'automation.recurring_scheduled', signal),
  ).toEqual(digest)
  expect(
    send.mock.calls.map(
      ([, init]): unknown =>
        typeof init.body === 'string' && JSON.parse(init.body),
    ),
  ).toEqual([
    { expectedRevision: rule.revision, ...selection },
    { expectedRevision: rule.revision },
  ])
})

it('distinguishes an obsolete collection from an invalid item selector and rejects another node’s result', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  send.mockResolvedValueOnce(
    Response.json(
      { code: 'stale_revision', message: 'changed' },
      { status: 409 },
    ),
  )
  send.mockResolvedValueOnce(
    Response.json(
      { code: 'invalid_automation_preview_selector', message: 'invalid' },
      { status: 400 },
    ),
  )
  send.mockResolvedValueOnce(Response.json(item))
  expect(
    await api.preview(rule, 'automation.collection_scheduled', signal),
  ).toBe('stale')
  expect(await api.preview(rule, { recordId }, signal)).toBe('trialSelector')
  expect(await api.preview(rule, { recordId, nodeId: 'other' }, signal)).toBe(
    'failed',
  )
  expect(send).toHaveBeenCalledTimes(3)
})

it('checks collection issues, dates, notification outcomes and ordered sample steps', async () => {
  const sample = { recordId, title: 'Planned' }
  const issue = {
    code: 'automation_notification_channel_unavailable',
    message: 'detail',
  }
  const collection = { truncated: false, samples: [sample], actionIssue: issue }
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  send.mockResolvedValueOnce(
    Response.json({
      ...collection,
      extra: 1,
      samples: [{ ...sample, extra: 1 }],
    }),
  )
  const read = connectAutomation(() => 'csrf').previewAutomationCollection
  const params = { projectId: 'apollo', ruleId: rule.id }
  expect(await read(params, rule.revision, signal)).toStrictEqual(collection)
  for (const invalid of [
    { actionIssue: { ...issue, extra: true } },
    { actionIssue: { ...issue, code: 'other' } },
    { filterDate: '2027-02-29' },
    { nextScheduledFor: '09:00' },
    { samples: [sample, sample] },
    { samples: [{ ...sample, steps: [] }] },
    {
      samples: [
        {
          ...sample,
          actionStatus: 'would_apply',
          reasonCode: 'automation_notification_no_recipients',
        },
      ],
    },
    {
      samples: [
        {
          ...sample,
          steps: [{ kind: 'send_notification', status: 'succeeded' }],
        },
      ],
    },
  ]) {
    send.mockResolvedValueOnce(Response.json({ ...collection, ...invalid }))
    await expect(read(params, rule.revision, signal)).rejects.toThrow()
  }
})

it('shows a scheduled instant in the rule’s named zone across a date boundary', async () => {
  const texts = await loadTexts('en', () => Error('offline'))
  await texts.later.get('automation')?.()?.arriving
  const t = speak<Message, Shared & Variables>(texts.instance.t)
  const clock = timeOf(t, 'en', {
    eventType: 'automation.collection_scheduled',
    typeId: 'bug',
    collection: {
      frequency: 'week',
      every: 1,
      startDate: '2026-12-21',
      weekday: 1,
      localTime: '07:30',
      timeZone: 'Asia/Shanghai',
    },
  })
  expect(clock('2026-12-20T23:30:00Z')).toMatch(
    /Dec 21, 2026.*07:30 \(Asia\/Shanghai\)/,
  )
})
