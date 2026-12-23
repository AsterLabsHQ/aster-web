import type { CalendarDate } from './calendar'
import { cn } from './cn'
import {
  DateRangeButton,
  useDateField,
  type DateFieldDates,
  type DateRangePresets,
} from './date-range-picker'
import { Glyph } from './glyph'
import { IconButton } from './icon-button'

export type RangeControlProps = {
  label: string
  placeholder: string
  previousLabel: string
  nextLabel: string
  clearLabel: string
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
  function previous() {
    onStep(-1)
  }
  function next() {
    onStep(1)
  }
  function clear() {
    onChange(undefined)
  }
  return (
    <div role="group" aria-label={props.label} className="flex items-center">
      {value && (
        <IconButton
          icon="ChevronLeft"
          label={previousLabel}
          onClick={previous}
        />
      )}
      <DateRangeButton
        aria-label={props.label + ' ' + field.text}
        open={field.isOpen}
        onOpen={field.open}
        className={cn(
          'inline-flex h-control-sm shrink-0 cursor-pointer items-center gap-1 rounded-sm border border-border bg-card px-2.5 text-body font-medium tabular-nums hover:bg-accent',
          field.empty ? 'text-muted-foreground' : 'text-foreground',
        )}
      >
        <Glyph name="Calendar" size="sm" />
        <span>{field.text}</span>
      </DateRangeButton>
      {value && (
        <>
          <IconButton icon="ChevronRight" label={nextLabel} onClick={next} />
          <IconButton icon="X" label={clearLabel} onClick={clear} />
        </>
      )}
      {field.picker}
    </div>
  )
}
