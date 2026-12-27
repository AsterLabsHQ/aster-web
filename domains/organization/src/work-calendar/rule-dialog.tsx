import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-calendar'
import {
  DateField,
  FormDialog,
  Input,
  RadioGroup,
  parseCalendarDate,
  type CalendarDate,
  type useOpening,
} from '@aster/ui'
import { useState } from 'react'
import { useDateLabels } from '../time-fields'
import type { CalendarRule } from './api'
import { ruleInput, type RuleEntry } from './form'

type Dialog = NonNullable<
  ReturnType<typeof useOpening<RuleEntry | undefined>>['now']
>

function ruleOptions(t: ReturnType<typeof useMessages>) {
  return [
    { value: 'off', label: t('workRuleOff') },
    { value: 'working', label: t('workRuleWorking') },
  ] as const
}

export function RuleDialog({
  dialog,
  onApply,
}: {
  readonly dialog: Dialog
  readonly onApply: (rule: CalendarRule) => void
}) {
  const t = useMessages()
  const locale = useLocale()
  const labels = useDateLabels()
  const [today] = useState(currentDay)
  const { value, open, returnFocus, onClose, onClosed } = dialog
  const rule = value?.rule
  const [date, setDate] = useState<CalendarDate | undefined>(
    rule ? parseCalendarDate(rule.date) : today,
  )
  const [status, setStatus] = useState<'working' | 'off'>(
    rule?.working === true ? 'working' : 'off',
  )
  const [repeat, setRepeat] = useState(rule?.repeatEveryDays?.toString() ?? '')
  const [until, setUntil] = useState<CalendarDate | undefined>(
    rule?.untilDate !== undefined
      ? parseCalendarDate(rule.untilDate)
      : undefined,
  )
  const [attempt, setAttempt] = useState<object>()
  const result = ruleInput(date, status === 'working', repeat, until)
  const issue = attempt && typeof result === 'string' ? result : undefined

  function dayField(
    label: string,
    start: CalendarDate | undefined,
    onChange: (next: CalendarDate | undefined) => void,
    error: string | undefined,
  ) {
    return (
      <DateField
        single
        label={label}
        start={start}
        end={undefined}
        form={{ error }}
        placeholder={t('datePlaceholder')}
        formatRange={(from, to) =>
          t('timelineDateRange', { start: from, end: to })
        }
        dates={{
          locale,
          today,
          labels,
          weekStartsOn: locale === 'zh-CN' ? 1 : 0,
          // Only the preview can say which dates are off.
          calendar: { isNonWorking: () => false },
        }}
        focusRequest={error !== undefined ? attempt : undefined}
        onChange={onChange}
      />
    )
  }
  return (
    <FormDialog
      title={t(value ? 'workRuleEdit' : 'workRuleAdd')}
      description={t('workRuleHelp')}
      open={open}
      returnFocus={returnFocus}
      onOpenChange={onClose}
      onClosed={onClosed}
      cancelLabel={t('stepCancel')}
      submitLabel={t(value ? 'workRuleApply' : 'membersAddSubmit')}
      onSubmit={() => {
        if (typeof result === 'string') setAttempt({})
        else {
          onApply(result)
          onClose()
        }
      }}
    >
      {dayField(
        t('workRuleDate'),
        date,
        setDate,
        issue === 'start' ? t('dateInvalid') : undefined,
      )}
      <RadioGroup<'working' | 'off'>
        label={t('workRuleStatus')}
        options={ruleOptions(t)}
        value={status}
        onValueChange={setStatus}
      />
      <Input
        label={t('workRuleRepeat')}
        value={repeat}
        onChange={setRepeat}
        error={issue === 'repeat' ? t('workRuleRepeatInvalid') : undefined}
        focusRequest={issue === 'repeat' ? attempt : undefined}
      />
      {dayField(
        t('workRuleUntil'),
        until,
        setUntil,
        issue === 'order'
          ? t('dateOrder')
          : issue === 'end'
            ? t('dateInvalid')
            : undefined,
      )}
    </FormDialog>
  )
}
