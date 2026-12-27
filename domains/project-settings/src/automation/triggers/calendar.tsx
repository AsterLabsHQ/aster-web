import { useMessages, type Text } from '@aster/i18n/automation-events'
import { Description, Select } from '@aster/ui'
import type { Schedule } from '../schedule'
import { weekdays } from '../schedule-lines'
import { ValueInput } from '../value-input'
import { PlanClock } from './clock'
import { limits, PlanNumber } from './number'

function frequencyOptions(t: Text) {
  return [
    { value: 'day', label: t('planDaily') },
    { value: 'week', label: t('planWeekly') },
    { value: 'month', label: t('planMonthly') },
  ] as const
}

function calendarField(name: string) {
  return { id: 'date', key: 'date', kind: 'date', name } as const
}

function byFrequency(
  { weekday, monthDay, ...rest }: Schedule,
  frequency: Schedule['frequency'],
): Schedule {
  return {
    ...rest,
    frequency,
    ...(frequency === 'week' && { weekday: weekday ?? 1 }),
    ...(frequency === 'month' && { monthDay: monthDay ?? 1 }),
  }
}

export function PlanCalendar({
  value,
  disabled,
  showErrors,
  onChange,
}: {
  readonly value: Schedule
  readonly disabled: boolean
  readonly showErrors: boolean
  readonly onChange: (value: Schedule) => void
}) {
  const t = useMessages()
  const { startDate, endDate, frequency } = value
  const frequencies = frequencyOptions(t)
  return (
    <>
      <Select
        label={t('planFrequency')}
        value={frequency}
        options={frequencies}
        disabled={disabled}
        onValueChange={(next) => {
          const item = frequencies.find((option) => option.value === next)
          if (item && next !== frequency)
            onChange(byFrequency(value, item.value))
        }}
      />
      <PlanNumber
        label={t('planEvery')}
        limit={limits.repeat}
        value={value.every}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(every) => {
          onChange({ ...value, every })
        }}
      />
      {frequency === 'week' && (
        <Select
          label={t('planWeekday')}
          value={String(value.weekday)}
          options={weekdays.map((day, index) => ({
            value: String(index + 1),
            label: t(day),
          }))}
          disabled={disabled}
          onValueChange={(day) => {
            onChange({ ...value, weekday: Number(day) })
          }}
        />
      )}
      {frequency === 'month' && (
        <>
          <Select
            label={t('planMonthDay')}
            value={String(value.monthDay)}
            options={[
              { value: String(-1), label: t('planLast') },
              ...Array.from({ length: 31 }, (_, i) => ({
                value: String(i + 1),
                label: t('planDayNumber', { day: i + 1 }),
              })),
            ]}
            disabled={disabled}
            onValueChange={(day) => {
              onChange({ ...value, monthDay: Number(day) })
            }}
          />
          <Description>{t('planSkipMonth')}</Description>
        </>
      )}
      <ValueInput
        field={calendarField(t('daysStart'))}
        value={startDate || undefined}
        showErrors={showErrors}
        disabled={disabled}
        required
        onChange={(day) => {
          onChange({ ...value, startDate: typeof day === 'string' ? day : '' })
        }}
      />
      <ValueInput
        field={calendarField(t('planEnd'))}
        value={endDate}
        showErrors={false}
        disabled={disabled}
        required={false}
        error={
          endDate !== undefined && endDate < startDate
            ? t('dateOrder')
            : undefined
        }
        onChange={(day) => {
          const { endDate: previous, ...base } = value
          if (previous !== day)
            onChange(typeof day === 'string' ? { ...base, endDate: day } : base)
        }}
      />
      <PlanClock
        value={value}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(clock) => {
          onChange({ ...value, ...clock })
        }}
      />
      <Description>{t('planAnchor')}</Description>
    </>
  )
}
