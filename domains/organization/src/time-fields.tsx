import { useMessages } from '@aster/i18n/organization'
import { Input, type DateRangeLabels } from '@aster/ui'
import { durationMinutes, durationText } from './duration'

export function DurationField({
  label,
  value,
  onChange,
  disabled = false,
  minimum = 0,
  maximum = 1440,
  focusRequest,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  minimum?: number
  maximum?: number
  focusRequest?: object | undefined
}) {
  const t = useMessages()
  const minutes = durationMinutes(value)
  const invalid =
    minutes === undefined || minutes < minimum || minutes > maximum
  return (
    <Input
      label={label}
      value={value}
      onChange={onChange}
      disabled={disabled}
      focusRequest={focusRequest}
      error={
        invalid
          ? t('orgDurationRange', {
              min: durationText(minimum),
              max: durationText(maximum),
            })
          : undefined
      }
    />
  )
}

export function useDateLabels(): DateRangeLabels {
  const t = useMessages()
  return {
    startLabel: t('dateStart'),
    endLabel: t('dateEnd'),
    placeholder: t('datePlaceholder'),
    previousMonthLabel: t('datePrevious'),
    nextMonthLabel: t('dateNext'),
    clearLabel: t('dateClear'),
    invalidDateText: t('dateInvalid'),
    invalidOrderText: t('dateOrder'),
    todayLabel: t('timelineToday'),
    inRangeLabel: t('dateIncluded'),
    nonWorkingLabel: t('dateNonWorking'),
  }
}
