import { useState } from 'react'
import type { CalendarDate } from './calendar'
import { cn } from './cn'
import {
  DateRangeButton,
  useDateField,
  type DateFieldDates,
} from './date-range-field'
import type { DateRangePresets } from './date-range-types'
import { Glyph } from './glyph'
import { useRequestedFocus } from './form-control'
import { IconButton } from './icon-button'

export type RangeControlProps = {
  label: string
  placeholder: string
  previousLabel: string
  nextLabel: string
  // Without it the dates cannot be taken away.
  clearLabel?: string | undefined
  formatRange: (start: string, end: string) => string
  dates: DateFieldDates
  presets?: DateRangePresets | undefined
  value:
    { readonly start: CalendarDate; readonly end: CalendarDate } | undefined
  onChange: (value: RangeControlProps['value']) => void
  onStep: (direction: -1 | 1) => void
  // The reason why a range cannot be shown, such as its length.
  refuse?: (start: CalendarDate, end: CalendarDate) => string | undefined
}

// The dates that a chart shows, with steps to the time before and after.
export function RangeControl({
  previousLabel,
  nextLabel,
  clearLabel,
  value,
  onChange,
  onStep,
  refuse,
  ...props
}: RangeControlProps) {
  const field = useDateField({
    ...props,
    ...(refuse && { refuse }),
    start: value?.start,
    end: value?.end,
    whole: true,
    onChange(start, end) {
      onChange(start && end ? { start, end } : undefined)
    },
  })
  // The button that clears goes away with the dates.
  const [cleared, setCleared] = useState<object>()
  const trigger = useRequestedFocus<HTMLButtonElement>(cleared)
  function previous() {
    onStep(-1)
  }
  function next() {
    onStep(1)
  }
  function clear() {
    setCleared({})
    onChange(undefined)
  }
  return (
    <fieldset aria-label={props.label} className="flex items-center">
      {value && (
        <IconButton
          icon="ChevronLeft"
          label={previousLabel}
          onClick={previous}
        />
      )}
      <DateRangeButton
        attach={trigger}
        aria-label={props.label + ' ' + field.text}
        open={field.isOpen}
        onOpen={field.open}
        look="toolbar"
      >
        <Glyph name="Calendar" size="sm" />
        <span className={cn(field.empty && 'text-muted-foreground')}>
          {field.text}
        </span>
      </DateRangeButton>
      {value && (
        <>
          <IconButton icon="ChevronRight" label={nextLabel} onClick={next} />
          {clearLabel !== undefined && (
            <IconButton icon="X" label={clearLabel} onClick={clear} />
          )}
        </>
      )}
      {field.picker}
    </fieldset>
  )
}
