import { expect, it, vi } from 'vitest'
import type { Cancellation, Token } from '@aster/transport'
import { connectAutomation } from '@aster/transport/automation'
import { recordId } from '../browser/records'

const projectId = 'apollo'
export const ruleId = 'assign'
export const presetId = 'review'
const params = { projectId, ruleId }
const executor = { id: 'worker', name: 'Worker', automationAssign: true }
const trigger = {
  eventType: 'work_item.created',
  typeId: 'story',
  includeImported: true,
}
const assign = {
  kind: 'set_assignees',
  assignees: { mode: 'add', kind: 'members', memberIds: ['maya'] },
}
const settings = {
  installationId: executor.id,
  name: 'Assign new stories',
  trigger,
  conditions: [{ fieldId: 'urgent', equals: true }],
  conditionMatch: 'all' as const,
  actions: [assign, { kind: 'set_dates', startDate: '', dueDate: 'today+3' }],
  enabled: true,
}
const updatedAt = '2026-12-21T11:50:00Z'
const rule = { ...settings, id: ruleId, projectId, revision: 4, updatedAt }
const changed = { ...rule, revision: 5 }
const paused = { ...changed, revision: 6, enabled: false }
const installed = {
  ...rule,
  id: 'new',
  revision: 1,
  actions: [assign],
  action: assign,
}
const template = {
  id: presetId,
  name: 'Assign for review',
  trigger,
  action: assign,
}
const templates = { configRevision: 7, items: [template] }
const source = {
  ruleId,
  ruleRevision: 4,
  eventId: 'e1',
  sourceRecordId: recordId,
}
const counts = { assignedCount: 1, excludedCount: 0 }
const preview = {
  ...source,
  actionKind: assign.kind,
  status: 'would_apply',
  steps: [
    {
      kind: assign.kind,
      status: 'would_apply',
      assigneeResult: { ...counts, memberIds: ['maya'] },
    },
    { kind: 'set_dates', status: 'skipped', reasonCode: 'other' },
  ],
}
const collection = {
  nextScheduledFor: updatedAt,
  filterDate: '2026-12-21',
  samples: [{ recordId, title: 'Match', steps: preview.steps }],
  truncated: false,
}
const run = {
  ...source,
  id: 'run',
  originKind: 'work_item',
  status: 'succeeded',
  processedAt: updatedAt,
  steps: [
    { kind: assign.kind, status: 'succeeded', assigneeResult: counts },
    { kind: 'set_dates', status: 'succeeded' },
  ],
}
const page = { items: [run], nextCursor: 'more' }
export const automationAnswers: readonly (readonly [string, unknown])[] = [
  ['listAutomationRules', { items: [rule] }],
  ['getAutomationRule', { ...rule, extra: 'discard' }],
  ['putAutomationRule', changed],
  ['pauseAutomationRule', paused],
  ['previewAutomationRule', preview],
  ['previewAutomationCollection', collection],
  ['getAutomationRuleRevision', rule],
  ['listAutomationRuns', page],
  ['listProjectAutomationExecutors', { items: [executor] }],
  ['listProjectAutomationTemplates', templates],
  ['activateProjectAutomationTemplate', installed],
]
const put = { ...settings, expectedRevision: 4 }
const trial = { eventId: 'e1', expectedRevision: 4 }
const activate = { installationId: executor.id, expectedConfigRevision: 7 }
export function automationRequest(
  id: string,
  body: Record<string, unknown> | undefined,
) {
  switch (id) {
    case 'listAutomationRuns':
      return [
        ['limit', '1'],
        ['cursor', 'a+b'],
      ]
    case 'putAutomationRule':
      expect(body).toStrictEqual(put)
      break
    case 'previewAutomationRule':
      expect(body).toStrictEqual(trial)
      break
    case 'previewAutomationCollection':
      expect(body).toBeUndefined()
      return [['expectedRevision', '4']]
    case 'pauseAutomationRule':
      expect(body).toStrictEqual({ expectedRevision: 5 })
      break
    case 'activateProjectAutomationTemplate':
      expect(body).toStrictEqual(activate)
      break
    case 'deleteAutomationRule':
      expect(body).toBeUndefined()
      return [['revision', '6']]
    default:
      return undefined
  }
  return []
}

export async function callAutomation(token: Token, signal: Cancellation) {
  const api = connectAutomation(token)
  expect(await api.listAutomationRules(projectId, signal)).toStrictEqual([rule])
  expect(
    await api.listProjectAutomationExecutors(projectId, signal),
  ).toStrictEqual([executor])
  expect(
    await api.listProjectAutomationTemplates(projectId, signal),
  ).toStrictEqual(templates)
  expect(await api.getAutomationRule(params, signal)).toStrictEqual(rule)
  expect(await api.previewAutomationRule(params, trial, signal)).toStrictEqual(
    preview,
  )
  expect(
    await api.previewAutomationCollection(params, 4, signal),
  ).toStrictEqual(collection)
  expect(await api.putAutomationRule(params, put)).toStrictEqual(changed)
  expect(await api.pauseAutomationRule(params, 5)).toStrictEqual(paused)
  expect(await api.listAutomationRuns(params, 'a+b', signal, 1)).toStrictEqual(
    page,
  )
  expect(await api.getAutomationRuleRevision(params, 4, signal)).toStrictEqual(
    rule,
  )
  await api.deleteAutomationRule(params, 6)
  expect(
    await api.activateProjectAutomationTemplate(
      { projectId, presetId },
      activate,
    ),
  ).toStrictEqual(installed)
}

const api = connectAutomation(() => 'csrf')
const { signal } = new AbortController()

it('checks rule identity and closed templates, run origins and delivery privacy', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  send.mockResolvedValueOnce(Response.json(rule))
  await expect(
    api.getAutomationRuleRevision(params, 3, signal),
  ).rejects.toThrow()
  send.mockResolvedValueOnce(
    Response.json({ ...templates, items: [{ ...template, extra: true }] }),
  )
  await expect(
    api.listProjectAutomationTemplates(projectId, signal),
  ).rejects.toThrow()
  for (const patch of [
    { ruleId: 'another' },
    { originKind: 'metric_digest' },
    { scheduledFor: updatedAt },
    {
      steps: [
        {
          kind: assign.kind,
          status: 'succeeded',
          assigneeResult: { ...counts, memberIds: ['maya'] },
        },
      ],
    },
  ]) {
    send.mockResolvedValueOnce(Response.json({ items: [{ ...run, ...patch }] }))
    await expect(
      api.listAutomationRuns(params, undefined, signal),
    ).rejects.toThrow()
  }
})
