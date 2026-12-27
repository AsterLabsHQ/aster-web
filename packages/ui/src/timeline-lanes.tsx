import { CircleHelp, X } from '@aster/ui/icons'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import {
  Fragment,
  createContext,
  useContext,
  useId,
  type ReactNode,
  type Ref,
} from 'react'
import { useScope } from './scope'
import { TimelineDisclosurePopup } from './timeline-card'

export type TimelineLaneDisclosure = {
  readonly buttonLabel: string
  readonly name: string
  readonly statsSummary: string
  readonly closeLabel: string
}

export const laneHintContext = createContext<ReturnType<
  typeof BaseTooltip.createHandle<string>
> | null>(null)

export function TimelineLaneSidebar({
  headerLabel,
  activeLaneDisclosure,
  disclosureSide = 'bottom',
  disclosureAlign = 'end',
  canvasRef,
  children,
}: {
  headerLabel: string
  activeLaneDisclosure?: TimelineLaneDisclosure | undefined
  disclosureSide?: 'top' | 'bottom'
  disclosureAlign?: 'start' | 'center' | 'end'
  canvasRef: Ref<HTMLDivElement>
  children: ReactNode
}) {
  const { host } = useScope()
  return (
    <div className="flex min-h-full w-full min-w-0 flex-col overflow-x-clip overflow-y-visible bg-card">
      <div
        data-timeline-header=""
        className="sticky top-0 z-sticky flex shrink-0 items-center justify-between gap-1 border-b border-border-subtle bg-sunken px-3 text-caption font-medium text-muted-foreground"
      >
        <span className="min-w-0 truncate">{headerLabel}</span>
        {activeLaneDisclosure !== undefined && (
          <BasePopover.Root>
            <BasePopover.Trigger
              type="button"
              aria-label={activeLaneDisclosure.buttonLabel}
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <CircleHelp size="sm" />
            </BasePopover.Trigger>
            <BasePopover.Portal container={host}>
              <BasePopover.Positioner
                side={disclosureSide}
                align={disclosureAlign}
                sideOffset={6}
                className="z-popover"
              >
                <TimelineDisclosurePopup>
                  <div className="mb-1.5 flex items-start justify-between gap-2">
                    <BasePopover.Title className="min-w-0 grow text-title-sm wrap-anywhere text-popover-foreground">
                      {activeLaneDisclosure.name}
                    </BasePopover.Title>
                    <BasePopover.Close
                      aria-label={activeLaneDisclosure.closeLabel}
                      className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                    >
                      <X size="sm" />
                    </BasePopover.Close>
                  </div>
                  <p className="text-caption wrap-anywhere text-muted-foreground tabular-nums">
                    {activeLaneDisclosure.statsSummary}
                  </p>
                </TimelineDisclosurePopup>
              </BasePopover.Positioner>
            </BasePopover.Portal>
          </BasePopover.Root>
        )}
      </div>
      <div
        ref={canvasRef}
        className="relative h-(--timeline-height) w-full shrink-0"
      >
        {children}
      </div>
    </div>
  )
}

export function TimelineLaneHeaderRow({
  ref,
  index,
  active,
  busy,
  avatar,
  name,
  stats,
  statSeparator,
  statsSummary,
  skeleton,
}: {
  ref?: Ref<HTMLDivElement>
  index: number
  active: boolean
  busy: boolean
  avatar?: ReactNode
  name?: string | undefined
  stats?: readonly string[] | undefined
  statSeparator?: string | undefined
  statsSummary?: string | undefined
  skeleton?: ReactNode
}) {
  const hint = useContext(laneHintContext)
  const nameHintId = useId()
  const statsHintId = useId()
  const label = name ?? ''
  const fullStats = statsSummary ?? stats?.join(' ') ?? ''
  const statItems =
    stats !== undefined
      ? stats.map((stat, statIndex) => (
          <Fragment key={statIndex}>
            {statIndex > 0 && statSeparator !== undefined && (
              <span
                aria-hidden="true"
                data-lane-stat-separator=""
                className="shrink-0 text-faint-foreground"
              >
                {statSeparator}
              </span>
            )}
            <span
              className={
                statIndex === stats.length - 1 ? 'min-w-0 truncate' : 'shrink-0'
              }
            >
              {stat}
            </span>
          </Fragment>
        ))
      : null
  return (
    <div
      ref={ref}
      data-index={index}
      data-lane-header=""
      data-active={active ? '' : undefined}
      aria-busy={busy}
      className="absolute top-0 left-0 flex h-(--lane-height) w-full translate-y-(--lane-y) items-start gap-2 overflow-hidden border-b border-border-subtle bg-card px-3 py-1.5 hover:bg-table-row-hover"
    >
      {busy || name === undefined ? (
        <>
          {avatar}
          <div className="flex min-w-0 grow flex-col gap-1">{skeleton}</div>
        </>
      ) : (
        <>
          {avatar}
          <div className="flex min-w-0 grow flex-col gap-0.5 overflow-hidden">
            {hint !== null ? (
              <BaseTooltip.Trigger
                handle={hint}
                id={nameHintId}
                payload={label}
                tabIndex={-1}
                type="button"
                closeOnClick={false}
                className="flex min-w-0 items-center text-left"
              >
                <span className="truncate text-body font-medium text-foreground">
                  {name}
                </span>
              </BaseTooltip.Trigger>
            ) : (
              <span className="truncate text-body font-medium text-foreground">
                {name}
              </span>
            )}
            {stats !== undefined && stats.length > 0 && (
              <>
                {hint !== null ? (
                  <BaseTooltip.Trigger
                    handle={hint}
                    id={statsHintId}
                    payload={fullStats}
                    tabIndex={-1}
                    type="button"
                    closeOnClick={false}
                    className="flex min-w-0 items-center overflow-hidden text-left"
                  >
                    <span
                      data-lane-stats=""
                      className="flex min-w-0 items-center gap-1.5 overflow-hidden text-caption whitespace-nowrap text-muted-foreground tabular-nums"
                    >
                      {statItems}
                    </span>
                  </BaseTooltip.Trigger>
                ) : (
                  <div
                    data-lane-stats=""
                    className="flex min-w-0 items-center gap-1.5 overflow-hidden text-caption whitespace-nowrap text-muted-foreground tabular-nums"
                  >
                    {statItems}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
