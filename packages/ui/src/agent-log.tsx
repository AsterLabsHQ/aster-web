import { ChevronRight, CircleAlert } from '@aster/ui/icons'
import { Button } from '@base-ui/react/button'
import { Collapsible } from '@base-ui/react/collapsible'
import {
  memo,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type Ref,
} from 'react'
import { watchMessages } from './agent-log-size'
import { position } from './edge-scroll'
import { CardAction, type CardActionProps } from './node-card'
import { rowHeight, scrollList } from './reorder-list/geometry'

export type AgentLogProps = {
  readonly label: string
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly entries: readonly {
    readonly id: string
    readonly time: string
    readonly kind:
      'state' | 'tool' | 'progress' | 'error' | 'question' | 'answer'
    readonly kindText: string
    readonly text: string
  }[]
  readonly earlier?: CardActionProps | undefined
  readonly latestLabel: string
  readonly expandLabel: string
  readonly collapseLabel: string
  readonly emptyText: string
}

function focusTrigger(event: MouseEvent<HTMLButtonElement>) {
  event.currentTarget.focus({ preventScroll: true })
}

type EntryProps = Pick<AgentLogProps, 'expandLabel' | 'collapseLabel'> & {
  row: Ref<HTMLDivElement> | undefined
  entry: AgentLogProps['entries'][number]
  reader: ReturnType<typeof createReader>
}

function sameEntry(a: EntryProps, b: EntryProps) {
  return (
    a.row === b.row &&
    a.reader === b.reader &&
    a.expandLabel === b.expandLabel &&
    a.collapseLabel === b.collapseLabel &&
    (a.entry === b.entry ||
      (a.entry.time === b.entry.time &&
        a.entry.kind === b.entry.kind &&
        a.entry.kindText === b.entry.kindText &&
        a.entry.text === b.entry.text))
  )
}

const Entry = memo(function Entry({
  row,
  entry,
  expandLabel,
  collapseLabel,
  reader,
}: EntryProps) {
  const { kindText, kind, time, text } = entry
  const [expanded, setExpanded] = useState(false)
  const [clipped, setClipped] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const message = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = frame.current
    const body = message.current
    if (!box || !body || expanded) return
    return reader.watch(body, () => {
      setClipped(rowHeight(body) > rowHeight(box))
    })
  }, [expanded, text, kind, reader])
  function toggle(event: MouseEvent<HTMLButtonElement>) {
    focusTrigger(event)
    reader.read()
    setExpanded(!expanded)
  }
  return (
    <div ref={row} className="flex min-w-0 items-start gap-2 wrap-anywhere">
      <div className="flex w-16 shrink-0 flex-col items-start text-caption text-muted-foreground">
        <span className="pt-0.5 whitespace-pre-wrap tabular-nums">{time}</span>
        {clipped && (
          <Button
            type="button"
            aria-expanded={expanded}
            onClick={toggle}
            className="min-h-6 max-w-full min-w-6 cursor-pointer rounded-sm text-left font-medium text-link hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast"
          >
            {expanded ? collapseLabel : expandLabel}
          </Button>
        )}
      </div>
      <span className="sr-only">{kindText}</span>
      {kind === 'error' && (
        <span className="mt-0.5 shrink-0 text-destructive-text">
          <CircleAlert />
        </span>
      )}
      <div
        ref={frame}
        data-agent-entry={expanded ? undefined : ''}
        className="min-w-0 grow"
      >
        <div
          ref={message}
          className={
            kind === 'tool'
              ? 'font-mono whitespace-pre-wrap'
              : kind === 'error'
                ? 'whitespace-pre-wrap text-destructive-text'
                : 'whitespace-pre-wrap'
          }
        >
          {text}
        </div>
      </div>
    </div>
  )
}, sameEntry)

function offset(content: HTMLElement, entry: HTMLElement) {
  return position(content, 0, 0).y - position(entry, 0, 0).y
}

function createReader() {
  let observeSize: ReturnType<typeof watchMessages> | undefined
  let first: { id: string; row: HTMLElement; offset: number } | undefined
  let anchor: typeof first
  let following = true
  function watch(element: HTMLElement, measure: () => void) {
    observeSize ??= watchMessages()
    return observeSize(element, measure)
  }
  return {
    watch,
    read: () => {
      anchor = undefined
      following = false
    },
    scroll(view: HTMLElement, content: HTMLElement) {
      const { top, height } = scrollList(view, 0)
      following = Math.ceil(top) + height >= rowHeight(content)
      return following
    },
    latest(view: HTMLElement, content: HTMLElement) {
      following = true
      scrollList(view, rowHeight(content))
    },
    observe(
      view: HTMLElement,
      content: HTMLElement,
      row: HTMLElement | null,
      entries: AgentLogProps['entries'],
      onResize: () => void,
    ) {
      const previous = first
      anchor =
        previous && entries.some((entry) => entry.id === previous.id)
          ? previous
          : undefined
      first =
        row && entries[0]
          ? { id: entries[0].id, row, offset: offset(content, row) }
          : undefined
      // New rows can grow again when their disclosure buttons appear.
      return watch(content, () => {
        if (following) {
          scrollList(view, rowHeight(content))
          anchor = undefined
        } else if (anchor) {
          const next = offset(content, anchor.row)
          scrollList(view, Math.round(next - anchor.offset))
          anchor = { ...anchor, offset: next }
        }
        if (first)
          first =
            first.row === anchor?.row
              ? anchor
              : { ...first, offset: offset(content, first.row) }
        onResize()
      })
    },
  }
}

function LogBody({ log }: { log: AgentLogProps }) {
  const {
    label,
    entries,
    earlier,
    latestLabel,
    expandLabel,
    collapseLabel,
    emptyText,
  } = log
  const [reader] = useState(createReader)
  const [following, setFollowing] = useState(true)
  const viewport = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const first = useRef<HTMLDivElement>(null)
  const hasEarlier = earlier !== undefined
  useLayoutEffect(() => {
    const view = viewport.current
    const body = content.current
    if (view && body)
      return reader.observe(view, body, first.current, entries, () => {
        setFollowing(reader.scroll(view, body))
      })
  }, [reader, entries, hasEarlier])
  function scroll() {
    if (viewport.current && content.current)
      setFollowing(reader.scroll(viewport.current, content.current))
  }
  function loadAction(action: CardActionProps): CardActionProps {
    return {
      ...action,
      onSelect() {
        viewport.current?.focus({ preventScroll: true })
        action.onSelect()
      },
    }
  }
  function latestAction(): CardActionProps {
    return {
      label: latestLabel,
      onSelect() {
        const view = viewport.current
        if (!view || !content.current) return
        view.focus({ preventScroll: true })
        reader.latest(view, content.current)
        setFollowing(true)
      },
    }
  }
  return (
    <div className="relative min-w-0">
      <Collapsible.Panel
        render={<section />}
        onScrollCapture={scroll}
        ref={viewport}
        aria-label={label}
        tabIndex={0}
        data-agent-log=""
        data-aster-scroll=""
        className="max-h-80 overflow-y-auto rounded-sm bg-sunken text-body text-foreground"
      >
        <div ref={content} className="flex min-w-0 flex-col gap-2 p-3">
          {earlier && (
            <div>
              <CardAction secondary action={loadAction(earlier)} />
            </div>
          )}
          {entries.length === 0 && (
            <p className="wrap-anywhere text-muted-foreground">{emptyText}</p>
          )}
          {entries.map((entry, index) => (
            <Entry
              key={entry.id}
              row={index === 0 ? first : undefined}
              entry={entry}
              expandLabel={expandLabel}
              collapseLabel={collapseLabel}
              reader={reader}
            />
          ))}
        </div>
      </Collapsible.Panel>
      {!following && (
        <div className="absolute right-3 bottom-2">
          <CardAction secondary action={latestAction()} />
        </div>
      )}
    </div>
  )
}

export function AgentLog(props: AgentLogProps) {
  const { label, open, onOpenChange } = props
  return (
    <Collapsible.Root
      open={open}
      onOpenChange={onOpenChange}
      className="min-w-0"
    >
      <Collapsible.Trigger
        onClick={focusTrigger}
        className="flex min-h-control-sm max-w-full cursor-pointer items-center gap-2 rounded-sm pr-2 text-left text-caption font-medium wrap-anywhere text-muted-foreground hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast"
      >
        <span className={open ? 'shrink-0 rotate-90' : 'shrink-0'}>
          <ChevronRight />
        </span>
        {label}
      </Collapsible.Trigger>
      {open && <LogBody log={props} />}
    </Collapsible.Root>
  )
}
