import { useMessages } from '@aster/i18n/automation-events'
import { Input, SearchSelect, timeZone, timeZones } from '@aster/ui'
import { useSelectLabels } from '../../choices'
import type { Clock } from '../schedule'
import { validTime } from '../schedule-validation'

export function PlanClock({
  value,
  disabled,
  showErrors,
  onChange,
}: {
  readonly value: Clock
  readonly disabled: boolean
  readonly showErrors: boolean
  readonly onChange: (clock: Clock) => void
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const zone = value.timeZone
  return (
    <>
      <Input
        label={t('planTime')}
        disabled={disabled}
        value={value.localTime}
        error={
          showErrors && !validTime(value.localTime)
            ? t('planTimeFormat')
            : undefined
        }
        onChange={(localTime) => {
          onChange({ localTime, timeZone: zone })
        }}
      />
      <SearchSelect
        label={t('settingsTimeZone')}
        placeholder={t('settingsTimeZoneChoose')}
        labels={{ ...labels, search: t('settingsTimeZoneSearch') }}
        items={timeZones(zone)}
        value={timeZone(zone)}
        disabled={disabled}
        onValueChange={(next) => {
          if (next) onChange({ localTime: value.localTime, timeZone: next.id })
        }}
      />
    </>
  )
}
