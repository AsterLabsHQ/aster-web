import { ChevronRight } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Input as BaseInput } from '@base-ui/react/input'
import { Popover } from '@base-ui/react/popover'
import { chartFrame, markPaneFocus } from './pane-focus-ring'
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
import { controlBox, useRequestedFocus } from './form-control'
import {
  imeConfirmation,
  isNativeComposing,
  selectEditorText,
  holdsFocus,
  stillFocused,
} from './grid-editor'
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

export type DateRangePickerProps = {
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

export function DateRangeTrigger({
  label,
  empty,
  focusRequest,
  children,
  open,
  onOpen,
}: {
  label?: string
  empty?: boolean
  focusRequest?: object | undefined
  children: string
  open: boolean
  onOpen: (anchor: HTMLElement) => void
}) {
  const target = useRequestedFocus<HTMLButtonElement>(focusRequest)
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
      ref={target}
      aria-label={label === undefined ? undefined : label + ' ' + children}
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      onPointerDown={holdFocus}
      onClick={toggle}
      className={
        label === undefined
          ? 'inline-flex h-control-md cursor-pointer items-center justify-center rounded-sm border border-border bg-card px-3 text-body font-medium text-foreground hover:bg-accent'
          : cn(
              controlBox({ size: 'md', trigger: true }),
              'pr-1 tabular-nums hover:bg-accent',
            )
      }
    >
      {label === undefined ? (
        children
      ) : (
        <span className={cn('truncate', empty === true && 'text-placeholder')}>
          {children}
        </span>
      )}
    </BaseButton>
  )
}

export function DateField({
  label,
  placeholder,
  formatRange,
  dates,
  start,
  end,
  single,
  onChange,
  focusRequest,
}: {
  label: string
  placeholder: string
  formatRange: (start: string, end: string) => string
  dates: Pick<
    DateRangePickerProps,
    'locale' | 'weekStartsOn' | 'today' | 'calendar' | 'labels'
  >
  start: CalendarDate | undefined
  end: CalendarDate | undefined
  single: boolean
  onChange: (
    start: CalendarDate | undefined,
    end: CalendarDate | undefined,
  ) => void
  focusRequest?: object | undefined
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
  function change(x: string, y: string, commit: boolean) {
    setStart(x)
    setEnd(y)
    if (commit) finish(x, y)
  }
  // An unfinished or refused text never reaches the caller.
  function finish(x: string, y: string) {
    setAnchor(null)
    const { start, end, error } = parseDateRange(x, y, dates.labels)
    if (error === undefined && (x !== opened.from || y !== opened.to))
      onChange(start, end)
  }
  function exit(reason: Parameters<DateRangePickerProps['onExit']>[0]) {
    if (reason === 'escape') setAnchor(null)
    else finish(a, b)
  }
  function display() {
    return from && to ? formatRange(from, to) : from || to || placeholder
  }
  return (
    <>
      <DateRangeTrigger
        label={label}
        empty={from === '' && to === ''}
        open={anchor !== null}
        onOpen={open}
        focusRequest={focusRequest}
      >
        {display()}
      </DateRangeTrigger>
      {anchor && (
        <DateRangePicker
          anchor={anchor}
          label={label}
          single={single}
          returnFocus
          commitOnPick
          locale={dates.locale}
          weekStartsOn={dates.weekStartsOn}
          today={dates.today}
          calendar={dates.calendar}
          labels={dates.labels}
          startText={a}
          endText={b}
          onChange={change}
          onExit={exit}
        />
      )}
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
  const { host } = useScope()
  const localStart = useRef<HTMLInputElement>(null)
  const startRef = props.inputRef ?? localStart
  const endRef = useRef<HTMLInputElement>(null)
  const prevRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const dayRef = useRef<HTMLButtonElement>(null)
  const clearRef = useRef<HTMLButtonElement>(null)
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
  const [editingStart, setEditingStart] = useState(true)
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
    if (single) {
      onChange(text, '', true)
      return
    }
    const a = editingStart ? text : startText
    const b = editingStart ? endText : text
    setCursor(date)
    setFocusRequest({ ...date })
    setHover(undefined)
    setPreviewing(false)
    setEditingStart(false)
    onChange(
      a,
      b,
      (enter || props.commitOnPick === true) &&
        !editingStart &&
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
      isStart,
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
            initialFocus={startRef}
            finalFocus={returnFocus ? () => anchor : false}
            onPointerDown={popupPointer}
            onFocus={focusEditor}
            onBlur={blur}
            onKeyDown={keydown}
            onCompositionStart={beginComposition}
            onCompositionEnd={endComposition}
            className="max-h-(--available-height) w-72 max-w-(--available-width) origin-(--transform-origin) overflow-auto rounded-md bg-popover p-3 text-body text-popover-foreground shadow-overlay transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100"
          >
            <div className={cn('grid gap-2', !single && 'grid-cols-2')}>
              <label className="flex min-w-0 flex-col gap-2 text-caption font-medium">
                {labels.startLabel}
                <BaseInput
                  ref={startRef}
                  aria-label={labels.startLabel}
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
              <tbody className="grid gap-0.5">{weeks.map(renderWeek)}</tbody>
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
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
