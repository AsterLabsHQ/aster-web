import { useMessages } from '@aster/i18n/work-calendar'
import {
  Button,
  Description,
  FormGroup,
  IconButton,
  Inline,
  ReorderList,
  useOpening,
} from '@aster/ui'
import { useState } from 'react'
import type { CalendarRule } from './api'
import type { RuleEntry } from './form'
import { RuleDialog } from './rule-dialog'

export function describeRule(
  t: ReturnType<typeof useMessages>,
  rule: CalendarRule,
) {
  const status = t(rule.working ? 'workRuleWorking' : 'workRuleOff')
  const name = t('workRuleName', { date: rule.date, status })
  if (rule.repeatEveryDays === undefined) return name
  const repeating = t('workRuleRepeats', { name, count: rule.repeatEveryDays })
  return rule.untilDate !== undefined
    ? t('workRuleEnds', { repeating, end: rule.untilDate })
    : repeating
}

export function Rules({
  entries,
  disabled,
  onChange,
}: {
  readonly entries: readonly RuleEntry[]
  readonly disabled: boolean
  readonly onChange: (entries: readonly RuleEntry[], date?: string) => void
}) {
  const t = useMessages()
  const { start, now } = useOpening<RuleEntry | undefined>()
  const [focus, setFocus] = useState<{ id: string | undefined }>()
  const full = entries.length === 100
  function remove(id: string) {
    const index = entries.findIndex((item) => item.id === id)
    const updated = entries.toSpliced(index, 1)
    const next = updated.at(index) ?? updated.at(index - 1)
    setFocus({ id: next?.id })
    onChange(updated)
  }
  function apply(rule: CalendarRule) {
    if (!now) return
    const entry = now.value
    const updated = entry
      ? entries.map((item) => (item.id === entry.id ? { ...item, rule } : item))
      : [...entries, { id: 'new-' + String(now.number), rule }]
    onChange(updated, rule.date)
  }
  return (
    <FormGroup label={t('workRules')}>
      <Description>{t('workRuleOrder')}</Description>
      <ReorderList
        items={entries.map((entry) => ({
          id: entry.id,
          entry,
          disabled,
          name: describeRule(t, entry.rule),
        }))}
        labels={{
          move: (name) => t('reorderMove', { name }),
          position: (name, position, total) =>
            t('reorderPosition', { name, position, total }),
          up: t('reorderUp'),
          down: t('reorderDown'),
        }}
        onReorder={(rows) => {
          onChange(rows.map(({ entry }) => entry))
        }}
        renderRow={({ entry, name, id }) => (
          <Inline className="w-full items-center justify-between gap-2">
            <Description>{name}</Description>
            <Inline className="items-center gap-1">
              <IconButton
                label={t('workRuleEditNamed', { name })}
                icon="Pencil"
                disabled={disabled}
                focusRequest={focus?.id === id ? focus : undefined}
                onClick={({ currentTarget }) => {
                  start(entry, { current: currentTarget })
                }}
              />
              <IconButton
                label={t('workRuleRemove', { name })}
                icon="X"
                disabled={disabled}
                onClick={() => {
                  remove(id)
                }}
              />
            </Inline>
          </Inline>
        )}
      />
      <Inline className="items-center gap-2">
        <Button
          icon="Plus"
          size="sm"
          disabled={disabled || full}
          keepsFocus
          focusRequest={focus?.id === undefined ? focus : undefined}
          onClick={({ currentTarget }) => {
            start(undefined, { current: currentTarget })
          }}
        >
          {t('workRuleAdd')}
        </Button>
        {full && <Description>{t('workRuleFull')}</Description>}
      </Inline>
      {now && <RuleDialog key={now.number} dialog={now} onApply={apply} />}
    </FormGroup>
  )
}
