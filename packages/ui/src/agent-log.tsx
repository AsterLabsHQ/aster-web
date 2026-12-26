import { ChevronRight, CircleAlert } from '@aster/ui/icons'
import { Button } from '@base-ui/react/button'
import { Collapsible } from '@base-ui/react/collapsible'
import { memo, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { CardAction, type CardActionProps } from './node-card'
import { createReadingPosition, type ReadingPosition } from './reading-position'
import { rowHeight } from './reorder-list/geometry'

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
  entry: AgentLogProps['entries'][number]
  reader: ReadingPosition
}

function sameEntry(a: EntryProps, b: EntryProps) {
  return (
    a.reader === b.reader &&
    a.expandLabel === b.expandLabel &&
    a.collapseLabel === b.collapseLabel &&
    (a.entry === b.entry ||
      (a.entry.id === b.entry.id &&
        a.entry.time === b.entry.time &&
        a.entry.kind === b.entry.kind &&
        a.entry.kindText === b.entry.kindText &&
        a.entry.text === b.entry.text))
  )
}

const Entry = memo(function Entry({
  entry,
  expandLabel,
  collapseLabel,
  reader,
}: EntryProps) {
  const { id, kindText, kind, time, text } = entry
  const [expanded, setExpanded] = useState(false)
  const [clipped, setClipped] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const message = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = row.current
    if (node) return reader.track(id, node)
  }, [reader, id])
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
    reader.holdControl(event.currentTarget)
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

function createLogReader() {
  return createReadingPosition({ startAtEnd: true })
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
  const [reader] = useState(createLogReader)
  const [following, setFollowing] = useState(true)
  const viewport = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const hasEarlier = earlier !== undefined
  useLayoutEffect(() => {
    const view = viewport.current
    const body = content.current
    if (!view || !body) return
    return reader.observe(
      view,
      body,
      entries.map((entry) => entry.id),
      (next) => {
        setFollowing(next.following)
      },
    )
  }, [reader, entries, hasEarlier])
  function scroll() {
    if (viewport.current && content.current)
      setFollowing(reader.scroll(viewport.current, content.current).following)
  }
  function loadAction(action: CardActionProps): CardActionProps {
    return {
      ...action,
      onSelect(event) {
        viewport.current?.focus({ preventScroll: true })
        action.onSelect(event)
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
        setFollowing(reader.latest(view, content.current).following)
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
              <CardAction variant="secondary" action={loadAction(earlier)} />
            </div>
          )}
          {entries.length === 0 && (
            <p className="wrap-anywhere text-muted-foreground">{emptyText}</p>
          )}
          {entries.map((entry) => (
            <Entry
              key={entry.id}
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
          <CardAction variant="secondary" action={latestAction()} />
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
