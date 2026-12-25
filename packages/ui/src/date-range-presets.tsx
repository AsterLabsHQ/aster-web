import { Button as BaseButton } from '@base-ui/react/button'
import {
  Fragment,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react'
import { formatCalendarDate, type CalendarDate } from './calendar'
import { cn } from './cn'
import { same } from './date-range-days'
import type { DateRangePickerProps, DateRangePresets } from './date-range-types'

// One stop for the Tab key. The arrow keys move between the ranges.
export function DateRangePresetList({
  presets: { label: name, items: presets },
  start,
  end,
  tabRef,
  onChange,
}: {
  presets: DateRangePresets
  start: CalendarDate | undefined
  end: CalendarDate | undefined
  tabRef: RefObject<HTMLButtonElement | null>
  onChange: DateRangePickerProps['onChange']
}) {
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
    if (presetFocus) tabRef.current?.focus({ preventScroll: true })
  }, [presetFocus, tabRef])
  function move(event: KeyboardEvent<HTMLElement>) {
    const { key } = event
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
    if (at === undefined) return
    setPresetCursor(at)
    setPresetFocus({})
    event.preventDefault()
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
          ref={tabbable ? tabRef : undefined}
          tabIndex={tabbable ? 0 : -1}
          aria-pressed={index === chosen}
          onClick={take}
          onKeyDown={move}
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
  return (
    <fieldset
      aria-label={name}
      className="flex w-28 shrink-0 flex-col gap-0.5 border-r border-border pr-3"
    >
      {presets.map(renderPreset)}
    </fieldset>
  )
}
