import { X } from '@aster/ui/icons'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { useState, type MouseEvent } from 'react'
import { cn } from './cn'
import { ActionTrigger, Button } from './controls'
import { useScope } from './scope'
import { Spinner } from './spinner'
import {
  TimelineDisclosurePopup,
  TimelineLinkRow,
  keyboardClick,
  type FollowLink,
  type LinkTarget,
} from './timeline-card'

type ScheduleEntry = {
  readonly barId: string
  readonly row?: number | undefined
  readonly title: string
  readonly fromText: string
  readonly toText: string
  readonly reasonText?: string | undefined
}

type ScheduleProposal = {
  readonly status: 'loading' | 'review' | 'applying' | 'failed'
  readonly statusText: string
  readonly bars: readonly ScheduleEntry[]
}

export type ScheduleControls = {
  readonly labels: {
    readonly regionLabel: string
    readonly changesLabel: string
    readonly closeLabel: string
    readonly cancelLabel: string
    readonly applyLabel: string
  }
  readonly proposal?: ScheduleProposal | undefined
  readonly onCancel: () => void
  readonly onApply: () => void
}

function entryTarget({ row, barId }: ScheduleEntry) {
  return row === undefined ? undefined : { row, barId }
}

function scheduleActions(status: ScheduleProposal['status']) {
  const applying = status === 'applying'
  return {
    applying,
    busy: applying || status === 'loading',
    failed: status === 'failed',
  }
}

export function ScheduleStrip({
  focusPane,
  controls,
  proposal,
  onFollowLink,
  side,
}: {
  focusPane: (focusVisible: boolean) => void
  controls: ScheduleControls
  proposal: ScheduleProposal
  onFollowLink: FollowLink
  side: 'top' | 'bottom'
}) {
  const { host } = useScope()
  const { labels } = controls
  const { status, statusText, bars } = proposal
  const { applying, busy, failed } = scheduleActions(status)
  const [list, setList] = useState({ open: false, restoreFocus: true })
  function toggle(open: boolean) {
    setList({ open, restoreFocus: true })
  }
  function follow(target: LinkTarget, focusVisible: boolean) {
    setList({ open: false, restoreFocus: false })
    onFollowLink(target, focusVisible)
  }
  function cancel(event: MouseEvent<HTMLButtonElement>) {
    focusPane(keyboardClick(event))
    controls.onCancel()
  }
  function apply(event: MouseEvent<HTMLButtonElement>) {
    focusPane(keyboardClick(event))
    controls.onApply()
  }
  function changesTrigger() {
    return { label: labels.changesLabel, disabled: busy }
  }
  return (
    <section
      aria-label={labels.regionLabel}
      className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-3 py-2 text-body"
    >
      <div
        className={cn(
          'flex min-w-0 grow items-center gap-2 wrap-anywhere',
          failed && 'text-destructive-text',
        )}
      >
        {busy && (
          <span aria-hidden="true" className="inline-flex">
            <Spinner size="sm" label={statusText} />
          </span>
        )}
        {statusText}
      </div>
      {!failed && (
        <BasePopover.Root open={list.open} onOpenChange={toggle}>
          <ActionTrigger
            Trigger={BasePopover.Trigger}
            trigger={changesTrigger()}
          />
          <BasePopover.Portal container={host}>
            <BasePopover.Positioner
              side={side}
              align="end"
              sideOffset={6}
              className="z-popover"
            >
              <TimelineDisclosurePopup restoreFocus={list.restoreFocus}>
                <div className="mb-1.5 flex items-start justify-between gap-2">
                  <BasePopover.Title className="min-w-0 grow text-title-sm wrap-anywhere text-popover-foreground">
                    {labels.changesLabel}
                  </BasePopover.Title>
                  <BasePopover.Close
                    aria-label={labels.closeLabel}
                    className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <X size="sm" />
                  </BasePopover.Close>
                </div>
                <ul className="-mx-2 text-body">
                  {bars.map((bar) => (
                    <TimelineLinkRow
                      key={bar.barId}
                      title={bar.title}
                      target={entryTarget(bar)}
                      onFollowLink={follow}
                    >
                      <del className="text-caption text-muted-foreground tabular-nums">
                        {bar.fromText}
                      </del>
                      <ins className="text-caption text-foreground tabular-nums no-underline">
                        {bar.toText}
                      </ins>
                      {bar.reasonText !== undefined && (
                        <span className="text-caption text-muted-foreground">
                          {bar.reasonText}
                        </span>
                      )}
                    </TimelineLinkRow>
                  ))}
                </ul>
              </TimelineDisclosurePopup>
            </BasePopover.Positioner>
          </BasePopover.Portal>
        </BasePopover.Root>
      )}
      <Button disabled={applying} onClick={cancel}>
        {labels.cancelLabel}
      </Button>
      {!failed && (
        <Button variant="primary" disabled={busy} onClick={apply}>
          {labels.applyLabel}
        </Button>
      )}
    </section>
  )
}
