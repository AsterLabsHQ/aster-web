import { useMessages } from '@aster/i18n/automation'
import { Description, Input, Select } from '@aster/ui'
import type { Field } from '../../api'
import type { StepProps, Text } from '../entry'
import { dateIssue, datesIssue } from '../step-validation'
import { ValueInput } from '../value-input'

function dateOptions(t: Text) {
  return [
    { value: 'keep', label: t('daysKeep'), start: undefined },
    { value: 'clear', label: t('dateClear'), start: '' },
    { value: 'today', label: t('daysRun'), start: 'today' },
    { value: 'after', label: t('daysAfter'), start: 'today+' },
    { value: 'before', label: t('daysBefore'), start: 'today-' },
    { value: 'exact', label: t('daysExact'), start: 'date' },
  ] as const
}

function dateField(name: string): Field {
  return { id: 'date', key: 'date', kind: 'date', name }
}

function dateMode(value: string | undefined) {
  if (value === undefined) return 'keep'
  if (value === '') return 'clear'
  if (value === 'today') return 'today'
  if (value.startsWith('today+')) return 'after'
  if (value.startsWith('today-')) return 'before'
  return 'exact'
}

function DateChoice({
  label,
  value,
  disabled,
  showErrors,
  order,
  onChange,
}: {
  readonly label: string
  readonly value: string | undefined
  readonly disabled: boolean
  readonly showErrors: boolean
  readonly order?: boolean
  readonly onChange: (next: string | undefined) => void
}) {
  const t = useMessages()
  const mode = dateMode(value)
  const options = dateOptions(t)
  const error = dateIssue(value)
  return (
    <>
      <Select
        label={label}
        value={mode}
        options={options}
        disabled={disabled}
        error={order === true ? t('dateOrder') : undefined}
        onValueChange={(next) => {
          if (next !== mode)
            onChange(options.find((option) => option.value === next)?.start)
        }}
      />
      {(mode === 'after' || mode === 'before') && (
        <Input
          label={t('daysNumber')}
          value={value?.slice(6) ?? ''}
          disabled={disabled}
          error={
            error !== undefined && (showErrors || (value?.length ?? 0) > 6)
              ? t(error)
              : undefined
          }
          onChange={(days) => {
            onChange((mode === 'after' ? 'today+' : 'today-') + days)
          }}
        />
      )}
      {mode === 'exact' && (
        <ValueInput
          field={dateField(t('daysPick', { date: label }))}
          value={value === 'date' ? undefined : value}
          disabled={disabled}
          showErrors={showErrors}
          required
          onChange={(next) => {
            onChange(typeof next === 'string' ? next : 'date')
          }}
        />
      )}
    </>
  )
}

export function SetDates({ value, disabled, showErrors, onChange }: StepProps) {
  const t = useMessages()
  const { kind, startDate, dueDate } = value
  return (
    <>
      <Description>{t('daysZone')}</Description>
      <DateChoice
        label={t('daysStart')}
        value={startDate}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(date) => {
          onChange({
            kind,
            ...(date !== undefined && { startDate: date }),
            ...(dueDate !== undefined && { dueDate }),
          })
        }}
      />
      <DateChoice
        label={t('daysDue')}
        value={dueDate}
        disabled={disabled}
        showErrors={showErrors}
        order={datesIssue(value) === 'dateOrder'}
        onChange={(date) => {
          onChange({
            kind,
            ...(date !== undefined && { dueDate: date }),
            ...(startDate !== undefined && { startDate }),
          })
        }}
      />
    </>
  )
}
