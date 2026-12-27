import { expect, it } from 'vitest'
import { ruleLine } from '../../domains/project-settings/src/automation/registry'
import { clock, date, definition, fixed, monday } from './automation-examples'
import { speak } from '../../packages/i18n/src/catalog'
import { loadTexts, type Locale } from '../../packages/i18n/src/index'
import type {
  Message,
  AutomationVariables,
} from '../../packages/i18n/src/texts/automation'
import type { Variables as Shared } from '../../packages/i18n/src/texts/shared'

async function words(locale: Locale) {
  const texts = await loadTexts(locale, () => Error('load'))
  await texts.later.get('automation')?.()?.arriving
  return speak<Message, Shared & AutomationVariables>(texts.instance.t)
}

it('names the planned weekday, local time, zone and selected node without displaying identifiers', async () => {
  const t = await words('en')
  const trigger = {
    eventType: 'automation.recurring_scheduled',
    schedule: monday,
  } as const
  expect(ruleLine(t, definition, { trigger, actions: [fixed] })).toBe(
    'Every Monday at 09:00, Asia/Shanghai, send a metrics digest',
  )
  const zh = await words('zh-CN')
  expect(ruleLine(zh, definition, { trigger, actions: [fixed] })).toContain(
    '星期一',
  )
  expect(
    ruleLine(t, definition, {
      trigger: {
        ...date,
        workflowId: 'review',
        nodeIds: ['check'],
        deadline: { ...clock, source: 'node_planned_due', offsetDays: -2 },
      },
      actions: [],
    }),
  ).toBe('2 days before due date of Check at 09:00, Asia/Shanghai')
})
