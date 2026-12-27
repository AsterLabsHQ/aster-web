import { expect, it } from 'vitest'
import { resumeInput } from '../../domains/project-settings/src/automation/data'
import { formOf } from '../../domains/project-settings/src/automation/model'
import type {
  Result,
  Rule,
} from '../../domains/project-settings/src/automation/port'
import {
  reasonText,
  statusText,
  stepReason,
} from '../../domains/project-settings/src/automation/results'
import { loadTexts, type Locale } from '../../packages/i18n/src/index'
import { options, rule } from './automation-examples'

it('enables the exact revision, including settings that cannot be represented in a form', () => {
  const complex: Rule = {
    ...rule,
    trigger: {
      eventType: 'work_item.date_reached',
      typeId: 'bug',
      deadline: {
        source: 'planned_due_date',
        timeZone: 'UTC',
        localTime: '09:00',
      },
    },
    conditions: [{ fieldId: 'retired', operator: 'gt', value: 5 }],
    actions: [
      ...rule.actions,
      {
        kind: 'send_channel_message',
        channelId: 'room',
        notificationTemplate: { title: 'Due' },
      },
    ],
  }
  const original = structuredClone(complex)
  expect(formOf(options, complex)).toBeUndefined()
  expect(resumeInput(complex)).toStrictEqual({
    expectedRevision: 8,
    name: 'Triage',
    installationId: 'runner',
    enabled: true,
    trigger: original.trigger,
    conditions: original.conditions,
    conditionMatch: 'any',
    actions: original.actions,
  })
  expect(complex).toStrictEqual(original)
})

const failed: Result = {
  status: 'failed',
  ruleId: 'example',
  ruleRevision: 8,
  reasonCode: 'automation_assignment_forbidden',
}
it('distinguishes a failed step from a rollback and a nonmatching trial', () => {
  const step = {
    kind: 'set_assignees',
    status: 'failed',
    reasonCode: 'automation_no_eligible_assignees',
  } as const
  const skipped = { kind: 'set_dates', status: 'skipped' } as const
  expect(stepReason(step, failed)).toBe('autoNoAssignees')
  expect(stepReason(skipped, failed)).toBe('autoAtomic')
  expect(
    stepReason(skipped, {
      ...failed,
      status: 'skipped',
      reasonCode: 'trigger_mismatch',
    }),
  ).toBe('autoNoMatch')
  expect(
    stepReason({ ...skipped, reasonCode: 'conditions_not_met' }, failed),
  ).toBe('autoNoMatchConditions')
  expect(statusText(failed)).toBe('autoFailed')
  expect(statusText({ ...failed, status: 'would_apply' })).toBe(
    'autoWouldApply',
  )
})

async function messages(locale: Locale) {
  const { instance, later } = await loadTexts(locale, () => Error('offline'))
  expect(instance.exists('autoNew')).toBe(false)
  await later.get('automation')?.()?.arriving
  return instance.t
}
it('loads result explanations with the section and never exposes unrecognized server text', async () => {
  const en = await messages('en')
  expect(en(reasonText('automation_assignment_forbidden'))).toBe(
    'The application can’t assign people in this project.',
  )
  expect(en(reasonText('transition_required_field'))).toBe(
    'This move requires someone to fill in a form.',
  )
  expect(en(reasonText('invalid_assignee'))).toBe(
    'An assignee must be an active person in this project.',
  )
  expect(en(reasonText('record_frozen'))).toBe('The item is frozen.')
  expect(en(reasonText('task_predecessors_incomplete_for_finish'))).toBe(
    'The preceding tasks must finish first.',
  )
  expect(en(reasonText('automation_assignees_unchanged'))).toBe(
    'The assignees would stay the same.',
  )
  expect(en(reasonText('automation_notification_no_recipients'))).toBe(
    'Nobody could receive the notification.',
  )
  expect(en(reasonText('unknown_reason'))).toBe(
    'No further details are available.',
  )
  const zh = await messages('zh-CN')
  expect(zh(reasonText('conditions_not_met'))).toBe('工作项不满足条件。')
  expect(zh(reasonText('constructor'))).toBe('暂无更多详情。')
})
