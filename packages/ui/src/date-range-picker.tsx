import { ChevronRight } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Input as BaseInput } from '@base-ui/react/input'
import { Popover } from '@base-ui/react/popover'
import {
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { formatCalendarDate, type CalendarDate } from './calendar'
import { moveDay, parseDateRange } from './calendar-grid'
import { cn } from './cn'
import { ErrorMessage } from './controls'
import { monthName } from './calendar-names'
import { DateRangeDays, focusButton, same } from './date-range-days'
import { DateRangePresetList } from './date-range-presets'
import type { DateRangePickerProps } from './date-range-types'
import {
  imeConfirmation,
  isNativeComposing,
  selectEditorText,
  holdsFocus,
  stillFocused,
} from './input-focus'
import { chartFrame, markPaneFocus } from './pane-focus'
import { useScope } from './scope'

function monthButtons(cursor: CalendarDate, weekStartsOn: 0 | 1) {
  const previous = moveDay(cursor, 'PageUp', weekStartsOn)
  const next = moveDay(cursor, 'PageDown', weekStartsOn)
  return { previous, next }
}

function keepOpen(_open: boolean, details: Popover.Root.ChangeEventDetails) {
  details.cancel()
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
  const { previous, next } = monthButtons(cursor, weekStartsOn)
  const atFirst = !previous || same(previous, cursor)
  const atLast = !next || same(next, cursor)
  const empty = startText === '' && endText === ''
  const given = props.presets
  const presets = given && given.items.length > 0 ? given : undefined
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
      if (presets) controls.unshift(presetRef)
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
  function stopPreview() {
    setPreviewing(false)
  }
  function pick(date: CalendarDate) {
    choose(date, false)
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
              presets ? 'w-104' : 'w-72',
              'max-h-(--available-height) max-w-(--available-width) origin-(--transform-origin) overflow-auto rounded-md bg-popover p-3 text-body text-popover-foreground shadow-overlay transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100',
            )}
          >
            <div className="flex gap-3">
              {presets && (
                <DateRangePresetList
                  presets={presets}
                  start={start}
                  end={end}
                  tabRef={presetRef}
                  onChange={onChange}
                />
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
                  <output className="font-medium">
                    {monthName(locale, cursor)}
                  </output>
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
                <DateRangeDays
                  locale={locale}
                  weekStartsOn={weekStartsOn}
                  today={today}
                  calendar={calendar}
                  labels={labels}
                  cursor={cursor}
                  cursorRef={dayRef}
                  range={{ start, end }}
                  band={{ start: from, end: to }}
                  previewing={previewRange}
                  single={single}
                  onHover={setHover}
                  onChoose={pick}
                />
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
