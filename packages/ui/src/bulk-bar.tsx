import { Toolbar } from '@base-ui/react/toolbar'
import {
  useCallback,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { Button, ToolbarAction } from './controls'
import { IconButton, ToolbarIcon } from './icon-button'
import { MenuParts, MenuAction, MenuSeparator } from './menu'
import { Spinner } from './spinner'
import { useRangeAnnouncement } from './range-announcement'
import { watchWidth } from './bulk-width'
import {
  frameSlot,
  fixedSlot,
  menuSlot,
  maxVisible,
  visibleActions,
  type WidthSlot,
} from './bulk-layout'
import type { IconName } from '@aster/ui/icons'

export type BulkAction = {
  readonly id: string
  readonly label: string
  readonly icon: IconName
  readonly tone?: 'destructive' | undefined
  readonly disabledReason?: string | undefined
  readonly onSelect: () => void
}

export type GridBulkBar = {
  readonly label: string
  readonly countText: string
  readonly actions: readonly BulkAction[]
  readonly moreLabel: string
  readonly clearLabel: string
  readonly busyText?: string | undefined
}

type Props = {
  bar: GridBulkBar
  open: boolean
  onClear: () => void
  onReturn: () => void
}

function ordinaryAction(action: BulkAction) {
  return action.tone === undefined
}
function destructiveAction(action: BulkAction) {
  return action.tone === 'destructive'
}

function useCountAnnouncement(open: boolean, text: string) {
  const [message, announce] = useState('')
  const { schedule, cancel } = useRangeAnnouncement(announce)
  if (!open && message !== '') announce('')
  if (open && message === '' && text !== '') announce(text)
  useLayoutEffect(() => {
    if (open && message !== text) schedule(text)
    return cancel
  }, [open, text, message, schedule, cancel])
  return message
}

function useMeasurements() {
  const [widths, setWidths] = useState<ReadonlyMap<WidthSlot, number>>(
    () => new Map(),
  )
  const report = useCallback((slot: WidthSlot, width: number) => {
    setWidths((prev) =>
      prev.get(slot) === width ? prev : new Map(prev).set(slot, width),
    )
  }, [])
  return { widths, report }
}

function useWidth(
  slot: WidthSlot,
  report: (slot: WidthSlot, width: number) => void,
) {
  return useCallback(
    (element: HTMLDivElement | null) => {
      if (element)
        return watchWidth(element, (width) => {
          report(slot, width)
        })
    },
    [report, slot],
  )
}

function Probe({
  slot,
  report,
  children,
}: {
  slot: WidthSlot
  report: (slot: WidthSlot, width: number) => void
  children: ReactNode
}) {
  const ref = useWidth(slot, report)
  return (
    <div
      ref={ref}
      className={
        slot === fixedSlot
          ? 'flex w-max items-center gap-1 border px-2'
          : 'flex w-max items-center pr-1'
      }
    >
      {children}
    </div>
  )
}

function Count({ value }: { value: GridBulkBar }) {
  const { busyText, countText } = value
  return (
    <>
      <span className="min-w-0 overflow-hidden px-2 text-body font-medium tabular-nums">
        <span className="flex min-w-28 items-center gap-2">
          {busyText !== undefined && <Spinner label={busyText} size="sm" />}
          {busyText ?? countText}
        </span>
      </span>
      <span aria-hidden="true" className="mr-1 h-5 w-px shrink-0 bg-border" />
    </>
  )
}

export function BulkBar(value: Props) {
  const { open, onReturn, onClear } = value
  const [last, setLast] = useState(value.bar)
  if (open && last !== value.bar) setLast(value.bar)
  const bar = open ? value.bar : last
  const { actions, busyText, label, clearLabel, moreLabel } = bar
  const announcement = useCountAnnouncement(open, bar.countText)
  const busy = busyText !== undefined
  const normal = actions.filter(ordinaryAction)
  const destructive = actions.filter(destructiveAction)
  const { widths, report } = useMeasurements()
  const frame = useWidth(frameSlot, report)
  const count = visibleActions(normal.length, destructive.length, widths)
  const visible = normal.slice(0, count)
  const more = actions.length > count
  const [first, setFirst] = useState<HTMLButtonElement | null>(null)
  const [menu, setMenu] = useState<HTMLButtonElement | null>(null)
  const [clear, setClear] = useState<HTMLButtonElement | null>(null)
  const [focused, setFocused] = useState<string>()
  const [inside, setInside] = useState(false)
  const [expanded, setExpanded] = useState(false)
  if (expanded && (!open || busy || !more)) setExpanded(false)
  useLayoutEffect(() => {
    if (!open) {
      if (inside) onReturn()
    } else if (
      focused !== undefined &&
      !visible.some((a) => a.id === focused) &&
      menu
    ) {
      menu.focus()
    }
  }, [open, inside, focused, menu, visible, onReturn])
  function clearRows() {
    onClear()
    onReturn()
  }
  function key(event: KeyboardEvent) {
    if (expanded) return
    if (event.key === 'Escape') onReturn()
    else if (event.key === 'Home') (first ?? menu ?? clear)?.focus()
    else if (event.key === 'End') clear?.focus()
    else return
    event.preventDefault()
  }
  function focusInside() {
    setInside(true)
  }
  function focusOutside() {
    setInside(false)
    setFocused(undefined)
  }
  function selectAction(id: string) {
    return () => {
      setFocused(id)
    }
  }
  function item(action: BulkAction) {
    return (
      <MenuAction
        key={action.id}
        tone={action.tone}
        icon={action.icon}
        disabled={busy || action.disabledReason !== undefined}
        disabledReason={action.disabledReason}
        onSelect={action.onSelect}
      >
        {action.label}
      </MenuAction>
    )
  }
  return (
    <>
      <output className="sr-only">{announcement}</output>
      <div
        ref={frame}
        className={
          open
            ? 'pointer-events-none absolute inset-x-4 bottom-4 z-sticky flex justify-center opacity-100 transition-opacity duration-base ease-enter motion-reduce:transition-opacity motion-reduce:duration-fast'
            : 'pointer-events-none absolute inset-x-4 bottom-4 z-sticky flex justify-center opacity-0 transition-opacity duration-fast ease-exit motion-reduce:transition-opacity motion-reduce:duration-fast'
        }
      >
        <div
          aria-hidden="true"
          className="invisible absolute inset-0 overflow-hidden whitespace-nowrap"
        >
          <Probe
            report={report}
            slot={fixedSlot}
            key={JSON.stringify([busyText, bar.countText])}
          >
            <Count value={bar} />
            <IconButton disabled icon="X" label={clearLabel} />
          </Probe>
          <Probe report={report} slot={menuSlot}>
            <IconButton disabled icon="Ellipsis" label={moreLabel} />
          </Probe>
          {normal.slice(0, maxVisible).map((a, i) => (
            <Probe
              key={JSON.stringify([i, a.id, a.label, a.icon])}
              report={report}
              slot={i}
            >
              <Button disabled variant="ghost" size="sm" icon={a.icon}>
                {a.label}
              </Button>
            </Probe>
          ))}
        </div>
        <Toolbar.Root
          aria-label={label}
          inert={!open}
          aria-hidden={!open}
          onFocusCapture={focusInside}
          onBlurCapture={focusOutside}
          onKeyDown={key}
          className={
            open
              ? 'pointer-events-auto flex h-control-xl max-w-full items-center gap-1 rounded-lg border border-border bg-popover px-2 whitespace-nowrap text-popover-foreground shadow-overlay motion-safe:transition-transform motion-safe:duration-base motion-safe:ease-enter'
              : 'flex h-control-xl max-w-full items-center gap-1 rounded-lg border border-border bg-popover px-2 whitespace-nowrap text-popover-foreground shadow-overlay motion-safe:translate-y-2 motion-safe:transition-transform motion-safe:duration-fast motion-safe:ease-exit'
          }
        >
          <Count value={bar} />
          {visible.map((a, i) => (
            <ToolbarAction
              key={a.id}
              attach={i === 0 ? setFirst : undefined}
              label={a.label}
              icon={a.icon}
              disabled={busy || a.disabledReason !== undefined}
              hint={a.disabledReason}
              onFocus={selectAction(a.id)}
              onSelect={a.onSelect}
            />
          ))}
          {more && (
            <MenuParts
              label={moreLabel}
              trigger={moreLabel}
              open={open && !busy && expanded}
              onOpenChange={setExpanded}
              returnToTrigger={open}
              toolbarTrigger={
                <ToolbarIcon
                  icon="Ellipsis"
                  attach={setMenu}
                  label={moreLabel}
                  disabled={busy}
                />
              }
            >
              {normal.slice(count).map(item)}
              {destructive.length > 0 && <MenuSeparator />}
              {destructive.map(item)}
            </MenuParts>
          )}
          <ToolbarIcon
            icon="X"
            attach={setClear}
            disabled={busy}
            label={clearLabel}
            onClear={clearRows}
          />
        </Toolbar.Root>
      </div>
    </>
  )
}
