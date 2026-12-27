import type { TriggerProps } from '../entry'
import { PlanCalendar } from './calendar'

export function RecurringScheduled({
  value,
  onChange,
  disabled,
  showErrors,
}: TriggerProps) {
  if (!value.schedule) return null
  return (
    <PlanCalendar
      value={value.schedule}
      disabled={disabled}
      showErrors={showErrors}
      onChange={(schedule) => {
        onChange({ ...value, schedule })
      }}
    />
  )
}
