import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { TooltipPortal } from './tooltip'
import {
  Fragment,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
} from 'react'
import { CancelButton } from './controls'
import { useHoverGuard } from './hover-guard'
import { hints } from './grid-hints'

export function BulkSpace({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="py-4">
      <div className="h-control-xl" />
    </div>
  )
}

export function GridFrame({
  fill = false,
  bulkProbe,
  bulk,
  aboveBulk = false,
  pasteLabels,
  cancelPaste,
  rangeSelection,
  ref,
  boundaryRef,
  sampleRef,
  number,
  ordering = false,
  children,
  emptyText,
  announcement,
  announcementKey,
  embedded = false,
}: {
  bulkProbe?: Ref<HTMLDivElement> | undefined
  fill?: boolean | undefined
  bulk?: ReactNode
  aboveBulk?: boolean
  pasteLabels?: { resolving: string; cancel: string } | undefined
  cancelPaste: () => void
  rangeSelection: {
    subscribe: (listener: () => void) => () => void
    hasRange: () => boolean
  }
  children: ReactNode
  emptyText: string | undefined
  announcement?: string | undefined
  announcementKey?: number
  ref: Ref<HTMLDivElement>
  boundaryRef?: Ref<HTMLDivElement> | undefined
  sampleRef: Ref<HTMLDivElement>
  number: string | undefined
  ordering?: boolean
  embedded?: boolean
}) {
  const [handle] = useState(() => BaseTooltip.createHandle<string>())
  const hasRange = useSyncExternalStore(
    rangeSelection.subscribe,
    rangeSelection.hasRange,
  )
  const { scrolled, dismissHover, onPointerMove, cancelStaleHover } =
    useHoverGuard()
  const [hoverOpen, setHoverOpen] = useState(false)

  function onOpenChange(
    open: boolean,
    details: BaseTooltip.Root.ChangeEventDetails,
  ) {
    if (cancelStaleHover(open, details)) return
    setHoverOpen(open && details.reason === 'trigger-hover')
  }

  // Revealing a keyboard-active cell scrolls too. Keep its explicit hint open.
  useLayoutEffect(() => {
    if (scrolled && hoverOpen && handle.isOpen) handle.close()
  }, [scrolled, hoverOpen, handle])

  return (
    <div
      data-aster-scroll={embedded ? undefined : ''}
      onPointerMove={embedded ? undefined : onPointerMove}
      onScrollCapture={embedded ? undefined : dismissHover}
      className={
        embedded
          ? 'relative w-full min-w-0 overflow-x-clip overflow-y-visible'
          : fill
            ? 'relative h-full min-w-0 overflow-x-auto'
            : 'relative min-w-0 overflow-x-auto'
      }
    >
      <output className="sr-only">
        <Fragment key={announcementKey}>{announcement ?? ''}</Fragment>
      </output>
      <div className="sr-only" aria-hidden="true">
        {bulkProbe && <BulkSpace ref={bulkProbe} />}
        <div
          ref={sampleRef}
          className="flex h-(--row-h) min-w-max items-center gap-1 px-1 text-body tabular-nums"
        >
          {ordering && <span className="size-6 shrink-0" />}
          <span className="min-w-6">{number}</span>
        </div>
      </div>
      <hints.Provider value={handle}>
        <div
          ref={embedded ? undefined : ref}
          className={
            embedded
              ? 'w-full min-w-0 overflow-x-clip overflow-y-visible'
              : fill
                ? 'relative h-full min-w-(--spacer-width)'
                : 'relative min-w-(--spacer-width)'
          }
        >
          {boundaryRef && (
            <div
              aria-hidden="true"
              className="pointer-events-none sticky top-0 h-0"
            >
              <div
                ref={boundaryRef}
                className="absolute start-(--pinned-start) top-0 h-(--grid-height) w-(--spacer-width) translate-y-(--row-y)"
              />
            </div>
          )}
          {children}
        </div>
      </hints.Provider>
      {bulk !== undefined && (
        <div className="sticky bottom-0 left-0 z-sticky h-0 w-full">{bulk}</div>
      )}
      {pasteLabels && (
        <div className="sticky bottom-2 left-0 z-sticky flex h-0 w-full flex-col items-center justify-end">
          <output className="flex shrink-0 items-center gap-2 rounded-md border border-border bg-card px-3 py-1 text-body text-foreground shadow-floating">
            {pasteLabels.resolving}
            <CancelButton onCancel={cancelPaste}>
              {pasteLabels.cancel}
            </CancelButton>
          </output>
          {aboveBulk && (
            <div aria-hidden="true" className="my-3 h-control-xl shrink-0" />
          )}
        </div>
      )}
      <BaseTooltip.Root
        handle={handle}
        disabled={hasRange}
        onOpenChange={onOpenChange}
      >
        {({ payload }) =>
          !hasRange && typeof payload === 'string' ? (
            <TooltipPortal content={payload} />
          ) : null
        }
      </BaseTooltip.Root>
      {emptyText !== undefined && (
        <div className="absolute top-1/2 flex w-full justify-center text-body text-muted-foreground">
          {emptyText}
        </div>
      )}
    </div>
  )
}
