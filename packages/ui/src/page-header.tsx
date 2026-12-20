import { Tooltip } from '@base-ui/react/tooltip'
import type { FocusEvent, ReactNode } from 'react'
import { useClippedText } from './use-clipped-text'
import { TooltipPortal } from './tooltip'

export type PageHeaderProps = {
  readonly mark?: ReactNode
  readonly title: string
  readonly tabs?: ReactNode
  readonly actions?: ReactNode
  readonly sidebarButton?: ReactNode
}

export function PageHeader({
  mark,
  title,
  tabs,
  actions,
  sidebarButton,
}: PageHeaderProps) {
  function revealTab(event: FocusEvent<HTMLDivElement>) {
    event.target.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
      behavior: 'instant',
    })
  }
  const { room, clipped, probe } = useClippedText(title)
  return (
    <header
      data-page-header=""
      className="flex min-w-0 shrink-0 items-center gap-3 border-b border-border-subtle bg-card px-4"
    >
      {sidebarButton != null && sidebarButton !== false && (
        <div className="flex shrink-0 md:hidden">{sidebarButton}</div>
      )}

      {mark != null && mark !== false && (
        <span className="flex size-5 shrink-0 items-center justify-center">
          {mark}
        </span>
      )}
      <div
        data-header-views=""
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <h1 ref={room} className="relative min-w-0 text-title font-semibold">
          {probe}
          {clipped ? (
            <Tooltip.Root>
              <Tooltip.Trigger
                render={<span />}
                tabIndex={0}
                className="block truncate"
              >
                {title}
              </Tooltip.Trigger>
              <TooltipPortal content={title} />
            </Tooltip.Root>
          ) : (
            <span className="block truncate">{title}</span>
          )}
        </h1>
        {tabs != null && tabs !== false && (
          <div
            data-header-tabs=""
            onFocus={revealTab}
            className="max-w-max min-w-0 shrink-0 grow overflow-x-auto whitespace-nowrap"
          >
            {tabs}
          </div>
        )}
      </div>
      {actions != null && actions !== false && (
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {actions}
        </div>
      )}
    </header>
  )
}
