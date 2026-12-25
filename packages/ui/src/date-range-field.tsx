import { cva } from 'class-variance-authority'
import { Button as BaseButton } from '@base-ui/react/button'
import {
  useContext,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { formatCalendarDate, type CalendarDate } from './calendar'
import { parseDateRange } from './calendar-grid'
import { cn } from './cn'
import { DateRangePicker } from './date-range-picker'
import type { DateRangePickerProps, DateRangePresets } from './date-range-types'
import {
  controlBox,
  FormBusyContext,
  FormControl,
  useRequestedFocus,
} from './form-control'

const dateButton = cva('cursor-pointer hover:bg-accent', {
  variants: {
    look: {
      plain:
        'inline-flex h-control-md items-center justify-center rounded-sm border border-border bg-card px-3 text-body font-medium text-foreground',
      toolbar:
        'inline-flex h-control-sm shrink-0 items-center gap-1 rounded-sm border border-border bg-card px-2.5 text-body font-medium text-foreground tabular-nums',
    },
  },
})

export function DateRangeButton({
  attach,
  open,
  onOpen,
  look,
  invalid = false,
  children,
  'aria-label': label,
  'aria-describedby': description,
}: {
  attach?: Ref<HTMLButtonElement>
  open: boolean
  onOpen: (anchor: HTMLElement) => void
  look: 'plain' | 'toolbar' | 'field'
  invalid?: boolean | undefined
  children: ReactNode
  'aria-label': string | undefined
  'aria-describedby'?: string | undefined
}) {
  // Focus leaving the picker closes it. Holding that back until the click keeps
  // the same press from closing the picker and opening it again.
  function holdFocus(event: PointerEvent<HTMLElement>) {
    if (open) event.preventDefault()
  }
  function toggle(event: MouseEvent<HTMLElement>) {
    if (open) event.currentTarget.focus({ preventScroll: true })
    else onOpen(event.currentTarget)
  }
  return (
    <BaseButton
      ref={attach}
      aria-label={label}
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-describedby={description}
      data-invalid={invalid ? '' : undefined}
      onPointerDown={holdFocus}
      onClick={toggle}
      className={
        look === 'field'
          ? cn(
              controlBox({ size: 'md', trigger: true }),
              'pr-1 tabular-nums hover:bg-accent data-invalid:border-invalid',
            )
          : dateButton({ look })
      }
    >
      {children}
    </BaseButton>
  )
}

export function DateRangeTrigger({
  label,
  empty,
  focusRequest,
  children,
  open,
  onOpen,
  invalid,
  description,
}: {
  label?: string
  empty?: boolean
  focusRequest?: object | undefined
  children: string
  open: boolean
  onOpen: (anchor: HTMLElement) => void
  invalid?: boolean | undefined
  description?: string | undefined
}) {
  const target = useRequestedFocus<HTMLButtonElement>(focusRequest)
  return (
    <DateRangeButton
      attach={target}
      aria-label={label === undefined ? undefined : label + ' ' + children}
      aria-describedby={description}
      invalid={invalid}
      open={open}
      onOpen={onOpen}
      look={label === undefined ? 'plain' : 'field'}
    >
      {label === undefined ? (
        children
      ) : (
        <span className={cn('truncate', empty === true && 'text-placeholder')}>
          {children}
        </span>
      )}
    </DateRangeButton>
  )
}

export type DateFieldDates = Pick<
  DateRangePickerProps,
  'locale' | 'weekStartsOn' | 'today' | 'calendar' | 'labels'
>

type DateFieldProps = {
  label: string
  placeholder: string
  formatRange: (start: string, end: string) => string
  dates: DateFieldDates
  start: CalendarDate | undefined
  end: CalendarDate | undefined
  allowClear?: boolean
  onChange: (
    start: CalendarDate | undefined,
    end: CalendarDate | undefined,
  ) => void
}

// The texts of an open picker. The caller hears only of a finished and valid range.
export function useDateField({
  label,
  placeholder,
  formatRange,
  dates,
  start,
  end,
  allowClear,
  onChange,
  single = false,
  presets,
  whole = false,
  refuse,
}: DateFieldProps & {
  single?: boolean
  presets?: DateRangePresets | undefined
  // Takes both dates or none.
  whole?: boolean
  refuse?: (start: CalendarDate, end: CalendarDate) => string | undefined
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const from = start ? formatCalendarDate(start) : ''
  const to = end ? formatCalendarDate(end) : ''
  const [a, setStart] = useState(from)
  const [b, setEnd] = useState(to)
  // A change by somebody else is no edit of this person.
  const [opened, setOpened] = useState({ from, to })
  function open(target: HTMLElement) {
    setOpened({ from, to })
    setStart(from)
    setEnd(to)
    setAnchor(target)
  }
  function read(x: string, y: string) {
    const parsed = parseDateRange(x, y, dates.labels)
    const refused =
      parsed.error === undefined && parsed.start && parsed.end
        ? refuse?.(parsed.start, parsed.end)
        : undefined
    return { ...parsed, refused }
  }
  // An unfinished or refused text never reaches the caller.
  function finish(x: string, y: string) {
    setAnchor(null)
    const { start, end, error, refused } = read(x, y)
    if (error !== undefined || refused !== undefined) return
    // The focus left before the second date.
    if (whole && !start !== !end) return
    if (x !== opened.from || y !== opened.to) onChange(start, end)
  }
  function change(x: string, y: string, commit: boolean) {
    setStart(x)
    setEnd(y)
    if (commit && read(x, y).refused === undefined) finish(x, y)
  }
  function exit(reason: Parameters<DateRangePickerProps['onExit']>[0]) {
    if (reason === 'escape') setAnchor(null)
    else finish(a, b)
  }
  return {
    empty: from === '' && to === '',
    text: from && to ? formatRange(from, to) : from || to || placeholder,
    isOpen: anchor !== null,
    open,
    picker: anchor && (
      <DateRangePicker
        anchor={anchor}
        label={label}
        single={single}
        presets={presets}
        allowClear={allowClear}
        whole={whole}
        returnFocus
        commitOnPick
        locale={dates.locale}
        weekStartsOn={dates.weekStartsOn}
        today={dates.today}
        calendar={dates.calendar}
        labels={dates.labels}
        startText={a}
        endText={b}
        error={read(a, b).refused}
        onChange={change}
        onExit={exit}
      />
    ),
  }
}

export function DateField({
  focusRequest,
  form,
  ...props
}: DateFieldProps & {
  single: boolean
  focusRequest?: object | undefined
  // Shows the label above the field, and what is wrong below it.
  form?: { readonly error: string | undefined }
}) {
  const field = useDateField(props)
  const busy = useContext(FormBusyContext)
  const trigger = (state?: {
    invalid: boolean
    description?: string | undefined
  }) => (
    <DateRangeTrigger
      label={props.label}
      empty={field.empty}
      open={field.isOpen}
      onOpen={(anchor) => {
        if (!busy) field.open(anchor)
      }}
      focusRequest={focusRequest}
      invalid={state?.invalid}
      description={state?.description}
    >
      {field.text}
    </DateRangeTrigger>
  )
  return (
    <>
      {form ? (
        <FormControl group label={props.label} error={form.error}>
          {trigger}
        </FormControl>
      ) : (
        trigger()
      )}
      {field.picker}
    </>
  )
}
