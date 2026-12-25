import { X } from '@aster/ui/icons'
import { Drawer } from '@base-ui/react/drawer'
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { holdsFocus } from './input-focus'
import { FollowContext } from './nav-target'
import { PageContext } from './page-context'
import { PaneHandle, type ResizeHandleProps } from './resize-handle'
import { DrawerScrim } from './scrim'
import { useScope } from './scope'
import { setPaneWidth } from './split-pane/geometry'
import { useMeasurements, useWidth } from './use-width'

const minSlot = 0
const maxSlot = 1
const dockSlot = 2
export type AppShellProps = {
  readonly skipLabel: string
  readonly rail: ReactNode
  readonly sidebar?: ReactNode
  readonly sidebarWidth?: number | undefined
  readonly onSidebarWidthChange: (width: number) => void
  readonly sidebarOpen: boolean
  readonly onSidebarOpenChange: (open: boolean) => void
  readonly labels: {
    readonly sidebar: string
    readonly resize: string
    readonly close: string
  }
  // Names the page. When it changes, focus that got lost goes to the page.
  readonly page?: string | undefined
  readonly children: ReactNode
  // Holds the page, for a dialog that gives it the focus.
  readonly mainRef?: RefObject<HTMLElement | null>
}

function Dock({
  min,
  max,
  initial,
  shell,
}: {
  min: number
  max: number
  initial: number
  shell: AppShellProps
}) {
  const { sidebar, sidebarWidth, onSidebarWidthChange, labels } = shell
  const [preview, setPreview] = useState<number>()
  const pane = useId()
  const width = Math.max(min, Math.min(max, preview ?? sidebarWidth ?? initial))
  function finish() {
    setPreview(undefined)
  }
  function applyWidth(element: HTMLDivElement | null) {
    if (element) setPaneWidth(element, width)
  }
  function resizeHandle(): ResizeHandleProps {
    return {
      label: labels.resize,
      width,
      min,
      max,
      onPreview: setPreview,
      onCommit: onSidebarWidthChange,
      onExit: finish,
    }
  }
  return (
    <div
      data-sidebar-dock=""
      ref={applyWidth}
      className="relative flex w-(--pane-width) shrink-0 flex-col border-r border-border-subtle bg-sidebar"
    >
      <div id={pane} className="min-h-0 flex-1">
        {sidebar}
      </div>
      <PaneHandle
        side="end"
        controls={pane}
        tabIndex={0}
        handle={resizeHandle()}
      />
    </div>
  )
}

function SidebarFrame({ shell }: { shell: AppShellProps }) {
  const { labels, sidebar, sidebarOpen, onSidebarOpenChange } = shell
  function closeDrawer() {
    onSidebarOpenChange(false)
  }
  const { host } = useScope()
  const { widths, report } = useMeasurements<number>()
  const minProbe = useWidth(minSlot, report)
  const maxProbe = useWidth(maxSlot, report)
  const dockProbe = useWidth(dockSlot, report)
  const min = widths.get(minSlot)
  const max = widths.get(maxSlot)
  const initial = widths.get(dockSlot)
  useLayoutEffect(() => {
    if (initial !== undefined && initial > 0 && sidebarOpen)
      onSidebarOpenChange(false)
  }, [initial, sidebarOpen, onSidebarOpenChange])
  return (
    <>
      <div
        aria-hidden="true"
        className="invisible absolute size-0 overflow-hidden"
      >
        <div data-sidebar-min="" ref={minProbe} />
        <div data-sidebar-max="" ref={maxProbe} />
        <div
          data-sidebar-default=""
          ref={dockProbe}
          className="hidden md:block"
        />
      </div>
      {initial !== undefined &&
      initial > 0 &&
      min !== undefined &&
      min > 0 &&
      max !== undefined &&
      max >= min ? (
        <Dock shell={shell} min={min} max={max} initial={initial} />
      ) : null}
      {initial === 0 && (
        <Drawer.Root
          open={sidebarOpen}
          onOpenChange={onSidebarOpenChange}
          swipeDirection="left"
        >
          <Drawer.Portal container={host}>
            <DrawerScrim />
            <Drawer.Viewport
              data-sidebar-viewport=""
              className="fixed inset-y-0 right-0 z-drawer overflow-hidden"
            >
              <Drawer.Popup
                data-sidebar-drawer=""
                className="flex h-full max-w-full flex-col bg-sidebar shadow-floating"
              >
                <div className="flex shrink-0 items-center justify-between gap-2 px-3 pt-2">
                  <Drawer.Title className="truncate text-caption text-muted-foreground">
                    {labels.sidebar}
                  </Drawer.Title>
                  <Drawer.Close
                    aria-label={labels.close}
                    className="flex size-control-sm shrink-0 cursor-pointer items-center justify-center rounded-sm hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast"
                  >
                    <X />
                  </Drawer.Close>
                </div>
                <Drawer.Content className="min-h-0 flex-1">
                  <FollowContext.Provider value={closeDrawer}>
                    {sidebar}
                  </FollowContext.Provider>
                </Drawer.Content>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </>
  )
}

export function AppShell(shell: AppShellProps) {
  const pageId = useId()
  const frame = useRef<HTMLDivElement>(null)
  const ownMain = useRef<HTMLElement>(null)
  const main = shell.mainRef ?? ownMain
  const [page, setPage] = useState({ name: shell.page, changed: false })
  if (page.name !== shell.page) setPage({ name: shell.page, changed: true })
  useLayoutEffect(() => {
    if (page.changed && frame.current && !holdsFocus(frame.current))
      main.current?.focus()
  }, [page, main])
  return (
    <div ref={frame} className="relative flex h-dvh min-w-0 overflow-hidden">
      <a
        href={`#${pageId}`}
        className="pointer-events-none absolute top-2 left-2 z-sticky rounded-sm bg-card px-3 py-2 text-foreground opacity-0 shadow-overlay focus:pointer-events-auto focus:opacity-100"
      >
        {shell.skipLabel}
      </a>
      {shell.rail}
      {shell.sidebar != null && shell.sidebar !== false && (
        <SidebarFrame shell={shell} />
      )}
      <main
        ref={main}
        data-app-main=""
        tabIndex={-1}
        id={pageId}
        className="flex min-w-0 flex-1 flex-col overflow-auto bg-background focus-visible:-outline-offset-2"
      >
        <PageContext.Provider value={main}>
          {shell.children}
        </PageContext.Provider>
      </main>
    </div>
  )
}
