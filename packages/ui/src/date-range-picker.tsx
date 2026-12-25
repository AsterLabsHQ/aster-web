import { cva } from 'class-variance-authority'
import { ChevronRight } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Input as BaseInput } from '@base-ui/react/input'
import { Popover } from '@base-ui/react/popover'
import { chartFrame, markPaneFocus } from './pane-focus'
import {
  Fragment,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import {
  addDays,
  compareDates,
  formatCalendarDate,
  type CalendarDate,
  type WorkCalendar,
} from './calendar'
import {
  calendarName,
  dayState,
  monthWeeks,
  moveDay,
  parseDateRange,
} from './calendar-grid'
import { cn } from './cn'
import { ErrorMessage } from './controls'
import {
  controlBox,
  FormBusyContext,
  FormControl,
  useRequestedFocus,
} from './form-control'
import {
  imeConfirmation,
  isNativeComposing,
  selectEditorText,
  holdsFocus,
  stillFocused,
} from './input-focus'
import { useScope } from './scope'

export type DateRangeLabels = {
  readonly startLabel: string
  readonly endLabel: string
  readonly placeholder: string
  readonly previousMonthLabel: string
  readonly nextMonthLabel: string
  readonly clearLabel: string
  readonly invalidDateText: string
  readonly invalidOrderText: string
  readonly todayLabel: string
  readonly inRangeLabel: string
  readonly nonWorkingLabel: string
}

// Ready ranges beside the calendar. A press takes one and closes the picker.
export type DateRangePresets = {
  readonly label: string
  readonly items: readonly {
    readonly id: string
    readonly label: string
    readonly start: CalendarDate
    readonly end: CalendarDate
  }[]
}

export type DateRangePickerProps = {
  presets?: DateRangePresets | undefined
  anchor: HTMLElement | null
  boundary?: HTMLElement | null | undefined
  hidden?: boolean | undefined
  inputRef?: RefObject<HTMLInputElement | null> | undefined
  returnFocus?: boolean | undefined
  label: string
  locale: string
  weekStartsOn: 0 | 1
  today: CalendarDate
  calendar: WorkCalendar
  labels: DateRangeLabels
  startText: string
  endText: string
  single?: boolean | undefined
  placeholder?: string | undefined
  allowClear?: boolean | undefined
  // Takes both dates or none, and asks for the missing one.
  whole?: boolean
  commitOnPick?: boolean | undefined
  error?: string | undefined
  conflictHint?: string | undefined
  onChange: (startText: string, endText: string, commit: boolean) => void
  onExit: (reason: 'enter' | 'escape' | 'tab' | 'shift-tab' | 'outside') => void
  onReveal?: (() => void) | undefined
  onFocusEditor?: (() => void) | undefined
  // Opened from a chart, which keeps its focus ring meanwhile.
  inChart?: boolean | undefined
}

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
  function change(x: string, y: string, commit: boolean) {
    setStart(x)
    setEnd(y)
    if (commit && read(x, y).refused === undefined) finish(x, y)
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

function keepOpen(_open: boolean, details: Popover.Root.ChangeEventDetails) {
  details.cancel()
}

function focusButton(event: PointerEvent<HTMLElement>) {
  event.preventDefault()
  event.currentTarget.focus({ preventScroll: true })
}

function same(a: CalendarDate, b: CalendarDate) {
  return compareDates(a, b) === 0
}

function calendarFormats(locale: string) {
  return {
    month: formatter(locale, { year: 'numeric', month: 'long' }),
    full: formatter(locale, { dateStyle: 'full' }),
  }
}
function monthButtons(cursor: CalendarDate, weekStartsOn: 0 | 1) {
  const previous = moveDay(cursor, 'PageUp', weekStartsOn)
  const next = moveDay(cursor, 'PageDown', weekStartsOn)
  return { previous, next }
}
function formatter(locale: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale, {
    ...options,
    timeZone: 'UTC',
    calendar: 'gregory',
  })
}

function weekdayNames(locale: string, first: 0 | 1) {
  const short = formatter(locale, { weekday: 'short' })
  const long = formatter(locale, { weekday: 'long' })
  const sunday = { year: 2024, month: 1, day: 7 }
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(sunday, index + first)
    return { name: calendarName(long, date), text: calendarName(short, date) }
  })
}

function accessibleName(
  name: string,
  labels: DateRangeLabels,
  start: boolean,
  end: boolean,
  inside: boolean,
  today: boolean,
  nonWorking: boolean,
) {
  return [
    name,
    start && labels.startLabel,
    end && labels.endLabel,
    inside && labels.inRangeLabel,
    today && labels.todayLabel,
    nonWorking && labels.nonWorkingLabel,
  ]
    .filter(Boolean)
    .join(' ')
}

export function DateRangePicker(props: DateRangePickerProps) {
  const {
    anchor,
    labels,
    calendar,
    locale,
    weekStartsOn,
    today,
    startText,
    single = false,
    allowClear = true,
    onChange,
    onExit,
    returnFocus = false,
  } = props
  const endText = single ? '' : props.endText
  // A single day is no start, so its text box is called like the field.
  const firstLabel = single ? props.label : labels.startLabel
  const { host } = useScope()
  const localStart = useRef<HTMLInputElement>(null)
  const startRef = props.inputRef ?? localStart
  const endRef = useRef<HTMLInputElement>(null)
  const prevRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const dayRef = useRef<HTMLButtonElement>(null)
  const clearRef = useRef<HTMLButtonElement>(null)
  const presetRef = useRef<HTMLButtonElement>(null)
  const context = useContext(chartFrame)
  const chart = props.inChart === true ? context : null
  const frame = chart?.frame
  const pane = chart?.pane
  useLayoutEffect(
    () => () => {
      // A press in the pane moves the focus there before this picker goes.
      if (frame && !(pane && holdsFocus(pane)))
        markPaneFocus(frame.current, false)
    },
    [frame, pane],
  )
  const messageId = useId()
  const {
    start,
    end,
    invalidStart,
    invalidEnd,
    error: builtIn,
  } = parseDateRange(startText, endText, labels)
  const error = builtIn ?? props.error
  const invalid = error !== undefined
  const described =
    invalid || props.conflictHint !== undefined ? messageId : undefined
  // Goes on with the date that is missing.
  const [editingStart, setEditingStart] = useState(
    props.whole !== true || startText === '' || endText !== '',
  )
  const [composing, setComposing] = useState(false)
  const [cursor, setCursor] = useState(start ?? end ?? today)
  const [hover, setHover] = useState<CalendarDate>()
  const [previewing, setPreviewing] = useState(false)
  const [focusRequest, setFocusRequest] = useState<CalendarDate>()
  useLayoutEffect(() => {
    if (focusRequest) dayRef.current?.focus({ preventScroll: true })
  }, [focusRequest])
  const preview = hover ?? (previewing ? cursor : undefined)
  const previewRange =
    preview !== undefined && (editingStart ? end : start) !== undefined
  const from = previewRange && editingStart ? preview : start
  const to = previewRange && !editingStart ? preview : end
  const formats = calendarFormats(locale)
  const month = calendarName(formats.month, cursor)
  const weeks = monthWeeks(cursor, weekStartsOn)
  const { previous, next } = monthButtons(cursor, weekStartsOn)
  const atFirst = !previous || same(previous, cursor)
  const atLast = !next || same(next, cursor)
  const empty = startText === '' && endText === ''
  const presets = props.presets?.items ?? []
  const chosen = presets.findIndex(
    (preset) =>
      start !== undefined &&
      end !== undefined &&
      same(preset.start, start) &&
      same(preset.end, end),
  )
  const [presetCursor, setPresetCursor] = useState(Math.max(0, chosen))
  const [presetFocus, setPresetFocus] = useState<object>()
  useLayoutEffect(() => {
    if (presetFocus) presetRef.current?.focus({ preventScroll: true })
  }, [presetFocus])
  function movePreset(key: string) {
    const last = presets.length - 1
    const at =
      key === 'ArrowDown'
        ? Math.min(last, presetCursor + 1)
        : key === 'ArrowUp'
          ? Math.max(0, presetCursor - 1)
          : key === 'Home'
            ? 0
            : key === 'End'
              ? last
              : undefined
    if (at === undefined) return false
    setPresetCursor(at)
    setPresetFocus({})
    return true
  }
  function focusSide(first: boolean, event: FocusEvent<HTMLInputElement>) {
    setEditingStart(first)
    setPreviewing(false)
    setHover(undefined)
    const selected = first ? start : end
    if (selected) setCursor(selected)
    selectEditorText(event.currentTarget)
  }
  function focusStart(event: FocusEvent<HTMLInputElement>) {
    focusSide(true, event)
  }
  function focusEnd(event: FocusEvent<HTMLInputElement>) {
    focusSide(false, event)
  }
  function change(a: string, b: string) {
    const parsed = parseDateRange(a, b, labels)
    const selected = editingStart ? parsed.start : parsed.end
    if (selected) setCursor(selected)
    onChange(a, b, false)
  }
  function changeStart(text: string) {
    change(text, endText)
  }
  function changeEnd(text: string) {
    change(startText, text)
  }
  function previousMonth() {
    if (previous) setCursor(previous)
    setPreviewing(false)
  }
  function nextMonth() {
    if (next) setCursor(next)
    setPreviewing(false)
  }
  function clear() {
    setEditingStart(true)
    setPreviewing(false)
    onChange('', '', false)
  }
  function choose(date: CalendarDate, enter: boolean) {
    const text = formatCalendarDate(date)
    setCursor(date)
    setFocusRequest({ ...date })
    setHover(undefined)
    setPreviewing(false)
    if (single) {
      onChange(text, '', true)
      return
    }
    const a = editingStart ? text : startText
    const b = editingStart ? endText : text
    // Both dates are needed, so an end without a start asks for the start.
    const incomplete = props.whole === true && a === ''
    setEditingStart(incomplete)
    onChange(
      a,
      b,
      (enter || props.commitOnPick === true) &&
        !editingStart &&
        !incomplete &&
        parseDateRange(a, b, labels).error === undefined,
    )
  }
  function blur(event: FocusEvent<HTMLDivElement>) {
    if (
      event.currentTarget.contains(event.relatedTarget) ||
      stillFocused(event.target)
    )
      return
    onExit('outside')
  }
  function focusEditor() {
    if (frame) markPaneFocus(frame.current, true)
    props.onFocusEditor?.()
  }
  function beginComposition() {
    setComposing(true)
  }
  function endComposition() {
    setComposing(false)
  }
  function popupPointer(event: PointerEvent<HTMLDivElement>) {
    event.stopPropagation()
    if (event.target !== startRef.current && event.target !== endRef.current)
      event.preventDefault()
  }
  function exit(reason: 'enter' | 'tab' | 'shift-tab') {
    if (invalid) {
      const field = invalidEnd && !invalidStart ? endRef : startRef
      field.current?.focus({ preventScroll: true })
      return
    }
    if (reason === 'enter' && props.whole === true && !startText !== !endText) {
      const missing = startText === '' ? startRef : endRef
      missing.current?.focus({ preventScroll: true })
      return
    }
    onExit(reason)
  }
  function keydown(event: KeyboardEvent<HTMLElement>) {
    event.stopPropagation()
    props.onReveal?.()
    const { key, target, shiftKey } = event
    if (composing || isNativeComposing(event) || imeConfirmation(event)) {
      if (key === 'Tab') event.preventDefault()
      return
    }
    if (key === 'Escape') {
      event.preventDefault()
      onExit('escape')
      return
    }
    if (key === 'Tab') {
      event.preventDefault()
      const controls = single
        ? [startRef, prevRef, nextRef, dayRef]
        : [startRef, endRef, prevRef, nextRef, dayRef]
      if (allowClear) controls.push(clearRef)
      if (presets.length > 0) controls.unshift(presetRef)
      const index = controls.findIndex((control) => control.current === target)
      const destination = index + (shiftKey ? -1 : 1)
      if (destination < 0 || destination >= controls.length)
        exit(shiftKey ? 'shift-tab' : 'tab')
      else controls.at(destination)?.current?.focus({ preventScroll: true })
      return
    }
    if (target === startRef.current || target === endRef.current) {
      if (event.altKey && key === 'ArrowDown') {
        event.preventDefault()
        dayRef.current?.focus({ preventScroll: true })
      } else if (key === 'Enter') {
        event.preventDefault()
        exit('enter')
      }
      return
    }
    if (target === presetRef.current) {
      if (movePreset(key)) event.preventDefault()
      return
    }
    if (target !== dayRef.current) return
    if (key === 'Enter' || key === ' ') {
      event.preventDefault()
      choose(cursor, key === 'Enter')
      return
    }
    const day = moveDay(cursor, key, weekStartsOn, shiftKey)
    if (day) {
      event.preventDefault()
      setHover(undefined)
      setPreviewing(true)
      setCursor(day)
      setFocusRequest(day)
    }
  }
  function stopHover() {
    setHover(undefined)
  }
  function stopPreview() {
    setPreviewing(false)
  }
  function renderDay(value: CalendarDate | undefined, index: number) {
    if (!value)
      return (
        <Fragment key={index}>
          <td aria-hidden="true" />
        </Fragment>
      )
    const date = value
    const active = same(cursor, date)
    const marked = same(today, date)
    const nonWorking = calendar.isNonWorking(date)
    const muted = nonWorking || cursor.month !== date.month
    const { isStart, isEnd, inside } = dayState(date, start, end)
    const endpoint = isStart || isEnd
    const band = dayState(date, from, to)
    const inBand =
      band.inside ||
      ((band.isStart || band.isEnd) &&
        from !== undefined &&
        to !== undefined &&
        compareDates(from, to) <= 0)
    const fill = previewRange ? 'bg-muted-hover' : 'bg-selected'
    const name = accessibleName(
      calendarName(formats.full, date),
      labels,
      isStart && !single,
      isEnd,
      inside,
      marked,
      nonWorking,
    )
    function enter() {
      setHover(date)
    }
    function select() {
      choose(date, false)
    }
    return (
      <Fragment key={index}>
        <td
          aria-selected={endpoint}
          className={cn(
            'relative',
            inBand && fill,
            (band.isStart || band.isEnd) && 'rounded-sm',
          )}
        >
          {inBand && band.isStart !== band.isEnd && (
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute inset-y-0 w-2',
                fill,
                band.isStart ? 'right-0' : 'left-0',
              )}
            />
          )}
          <BaseButton
            type="button"
            aria-label={name}
            ref={active ? dayRef : undefined}
            tabIndex={active ? 0 : -1}
            onPointerDown={focusButton}
            onPointerEnter={enter}
            onPointerLeave={stopHover}
            onClick={select}
            className={cn(
              'relative flex h-7 w-full cursor-pointer items-center justify-center rounded-sm tabular-nums focus-visible:-outline-offset-2',
              endpoint
                ? 'border border-ring bg-primary font-medium text-primary-foreground focus-visible:outline-primary-foreground'
                : muted
                  ? 'text-muted-foreground'
                  : 'text-foreground',
              !endpoint && !inBand && 'hover:bg-accent',
            )}
          >
            {date.day}
            {marked && (
              <span
                aria-hidden="true"
                className="absolute bottom-0.5 size-1 rounded-full bg-current"
              />
            )}
          </BaseButton>
        </td>
      </Fragment>
    )
  }
  function renderWeek(week: (CalendarDate | undefined)[], index: number) {
    return (
      <Fragment key={index}>
        <tr className="grid grid-cols-7 overflow-hidden rounded-sm">
          {week.map(renderDay)}
        </tr>
      </Fragment>
    )
  }
  function renderWeekday(day: { name: string; text: string }) {
    return (
      <Fragment key={day.name}>
        <th
          aria-label={day.name}
          className="flex h-7 items-center justify-center text-caption text-muted-foreground"
        >
          {day.text}
        </th>
      </Fragment>
    )
  }
  function renderPreset(
    { id, label, start, end }: DateRangePresets['items'][number],
    index: number,
  ) {
    function take() {
      onChange(formatCalendarDate(start), formatCalendarDate(end), true)
    }
    const tabbable = index === presetCursor
    return (
      <Fragment key={id}>
        <BaseButton
          type="button"
          ref={tabbable ? presetRef : undefined}
          tabIndex={tabbable ? 0 : -1}
          aria-pressed={index === chosen}
          onClick={take}
          className={cn(
            'flex h-7 w-full cursor-pointer items-center rounded-sm px-2 text-left text-body',
            index === chosen
              ? 'bg-selected font-medium text-selected-foreground hover:bg-selected-hover'
              : 'text-foreground hover:bg-accent',
          )}
        >
          <span className="truncate">{label}</span>
        </BaseButton>
      </Fragment>
    )
  }
  if (!anchor) return null
  return (
    <Popover.Root open modal={false} onOpenChange={keepOpen}>
      <Popover.Portal container={host}>
        <Popover.Positioner
          anchor={anchor}
          sticky
          collisionBoundary={props.boundary ?? undefined}
          align="start"
          sideOffset={4}
          className={cn(
            'z-popover',
            props.hidden === true && 'pointer-events-none opacity-0',
          )}
        >
          <Popover.Popup
            aria-label={props.label}
            initialFocus={editingStart ? startRef : endRef}
            finalFocus={returnFocus ? () => anchor : false}
            onPointerDown={popupPointer}
            onFocus={focusEditor}
            onBlur={blur}
            onKeyDown={keydown}
            onCompositionStart={beginComposition}
            onCompositionEnd={endComposition}
            className={cn(
              presets.length > 0 ? 'w-104' : 'w-72',
              'max-h-(--available-height) max-w-(--available-width) origin-(--transform-origin) overflow-auto rounded-md bg-popover p-3 text-body text-popover-foreground shadow-overlay transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100',
            )}
          >
            <div className="flex gap-3">
              {props.presets && presets.length > 0 && (
                <fieldset
                  aria-label={props.presets.label}
                  className="flex w-28 shrink-0 flex-col gap-0.5 border-r border-border pr-3"
                >
                  {presets.map(renderPreset)}
                </fieldset>
              )}
              <div className="min-w-0 grow">
                <div className={cn('grid gap-2', !single && 'grid-cols-2')}>
                  <label className="flex min-w-0 flex-col gap-2 text-caption font-medium">
                    {firstLabel}
                    <BaseInput
                      ref={startRef}
                      aria-label={firstLabel}
                      aria-invalid={invalid && (invalidStart || !invalidEnd)}
                      aria-describedby={described}
                      value={startText}
                      placeholder={props.placeholder ?? labels.placeholder}
                      onFocus={focusStart}
                      onValueChange={changeStart}
                      className={cn(
                        'h-control-md min-w-0 rounded-sm border bg-card px-2 text-body text-card-foreground tabular-nums placeholder:text-placeholder aria-invalid:border-invalid',
                        editingStart ? 'border-ring' : 'border-input',
                      )}
                    />
                  </label>
                  {!single && (
                    <label className="flex min-w-0 flex-col gap-2 text-caption font-medium">
                      {labels.endLabel}
                      <BaseInput
                        ref={endRef}
                        aria-label={labels.endLabel}
                        aria-invalid={invalid && (invalidEnd || !invalidStart)}
                        aria-describedby={described}
                        value={endText}
                        placeholder={props.placeholder ?? labels.placeholder}
                        onFocus={focusEnd}
                        onValueChange={changeEnd}
                        className={cn(
                          'h-control-md min-w-0 rounded-sm border bg-card px-2 text-body text-card-foreground tabular-nums placeholder:text-placeholder aria-invalid:border-invalid',
                          editingStart ? 'border-input' : 'border-ring',
                        )}
                      />
                    </label>
                  )}
                </div>
                <div className="mt-2 h-5 overflow-auto text-caption">
                  {error !== undefined ? (
                    <ErrorMessage id={messageId}>{error}</ErrorMessage>
                  ) : (
                    <span id={messageId} className="text-warning-text">
                      {props.conflictHint}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <BaseButton
                    ref={prevRef}
                    type="button"
                    disabled={atFirst}
                    focusableWhenDisabled
                    aria-label={labels.previousMonthLabel}
                    onClick={previousMonth}
                    onPointerDown={focusButton}
                    onFocus={stopPreview}
                    className="inline-flex size-7 cursor-pointer items-center justify-center rounded-sm hover:bg-accent data-disabled:opacity-60"
                  >
                    <span className="rotate-180">
                      <ChevronRight size="sm" />
                    </span>
                  </BaseButton>
                  <output className="font-medium">{month}</output>
                  <BaseButton
                    ref={nextRef}
                    type="button"
                    disabled={atLast}
                    focusableWhenDisabled
                    aria-label={labels.nextMonthLabel}
                    onClick={nextMonth}
                    onPointerDown={focusButton}
                    onFocus={stopPreview}
                    className="inline-flex size-7 cursor-pointer items-center justify-center rounded-sm hover:bg-accent data-disabled:opacity-60"
                  >
                    <ChevronRight size="sm" />
                  </BaseButton>
                </div>
                <table className="block w-full" role="grid" aria-label={month}>
                  <thead className="block">
                    <tr className="grid grid-cols-7">
                      {weekdayNames(locale, weekStartsOn).map(renderWeekday)}
                    </tr>
                  </thead>
                  <tbody className="grid gap-0.5">
                    {weeks.map(renderWeek)}
                  </tbody>
                </table>
                {allowClear && (
                  <div className="mt-2 flex justify-end">
                    <BaseButton
                      type="button"
                      ref={clearRef}
                      disabled={empty}
                      focusableWhenDisabled
                      onPointerDown={focusButton}
                      onClick={clear}
                      onFocus={stopPreview}
                      className="inline-flex h-7 cursor-pointer items-center justify-center rounded-sm px-2 text-body hover:bg-accent data-disabled:opacity-60"
                    >
                      {labels.clearLabel}
                    </BaseButton>
                  </div>
                )}
              </div>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
