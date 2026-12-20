import { Drawer } from '@base-ui/react/drawer'
import { ScrollArea } from '@base-ui/react/scroll-area'
import {
  useEffectEvent,
  useId,
  useLayoutEffect,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { useHandleFocus } from './grid-parts'
import { DrawerCloseIcon } from './icon-button'
import { PaneHandle, type ResizeHandleProps } from './resize-handle'
import { useScope } from './scope'
import { setPaneWidth } from './split-pane/geometry'
import { useMeasurements, useWidth } from './use-width'

export type DetailDrawerProps = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly title: string
  readonly itemKey: string
  readonly focusRequest?: object | undefined
  readonly breadcrumb: ReactNode
  readonly actions?: ReactNode
  readonly width?: number | undefined
  readonly onWidthChange: (width: number) => void
  readonly footer?: ReactNode
  readonly returnFocus: RefObject<HTMLElement | null>
  readonly labels: {
    readonly close: string
    readonly resize: string
  }
  readonly children: ReactNode
}

function Body({ children }: { children: ReactNode }) {
  return (
    <ScrollArea.Root className="min-h-0 grow">
      <ScrollArea.Viewport
        data-drawer-body=""
        className="h-full overscroll-contain focus-visible:-outline-offset-2"
      >
        <ScrollArea.Content data-drawer-content="">
          {children}
        </ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar className="flex w-2 justify-center">
        <ScrollArea.Thumb className="w-1 rounded-xs bg-scrollbar-thumb hover:bg-scrollbar-thumb-hover" />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  )
}

export function DetailDrawer({
  open,
  onOpenChange,
  title,
  itemKey,
  focusRequest,
  breadcrumb,
  actions,
  width,
  onWidthChange,
  footer,
  returnFocus,
  labels,
  children,
}: DetailDrawerProps) {
  const { host } = useScope()
  const popup = useHandleFocus()
  const pane = useId()
  const [focused, setFocused] = useState(false)
  const [preview, setPreview] = useState<number>()
  const { widths, report } = useMeasurements<number>()
  const minimum = useWidth(0, report)
  const maximum = useWidth(1, report)
  const initial = useWidth(2, report)
  const min = widths.get(0) ?? 0
  const max = widths.get(1) ?? 0
  const preferred = width ?? widths.get(2)
  const ready = min > 0 && preferred !== undefined && widths.has(1)
  const modal = max === 0
  if ((!open || modal) && preview !== undefined) setPreview(undefined)
  const current = ready ? Math.min(max, Math.max(min, preview ?? preferred)) : 0

  function focusDrawer() {
    popup.node?.focus({ preventScroll: true })
  }
  function resizeHandle(): ResizeHandleProps {
    return {
      width: current,
      min,
      max,
      label: labels.resize,
      onPreview: setPreview,
      onCommit: onWidthChange,
      onExit: focusDrawer,
    }
  }
  function enter() {
    setFocused(true)
  }
  function leave() {
    setFocused(false)
  }
  const fitWindow = useEffectEvent(() => {
    if (open && !focused) focusDrawer()
  })
  useLayoutEffect(() => {
    fitWindow()
  }, [modal])
  const focusRequested = useEffectEvent(() => {
    if (open) focusDrawer()
  })
  // Base UI waits for the next frame to set the first focus. A key pressed
  // before that would still go to the list.
  useLayoutEffect(() => {
    focusRequested()
  }, [itemKey, focusRequest, popup.node])

  function change(nextOpen: boolean, details: Drawer.Root.ChangeEventDetails) {
    if (details.reason === 'escape-key' && !focused) {
      details.cancel()
      details.allowPropagation()
      return
    }
    onOpenChange(nextOpen)
  }
  function applyWidth(element: HTMLDivElement | null) {
    if (element) setPaneWidth(element, current)
  }
  return (
    <>
      <div
        aria-hidden="true"
        className="invisible fixed inset-x-0 top-0 h-0 overflow-hidden"
      >
        <div ref={minimum} data-drawer-probe="min" />
        <div ref={initial} data-drawer-probe="initial" />
        <div
          ref={maximum}
          data-drawer-probe="max"
          className="hidden lg:block"
        />
      </div>
      {ready && (
        <Drawer.Root
          open={open}
          modal={modal}
          disablePointerDismissal
          onOpenChange={change}
        >
          <Drawer.Portal container={host}>
            <Drawer.Viewport ref={applyWidth}>
              <Drawer.Popup
                ref={popup.attach}
                finalFocus={returnFocus}
                onFocusCapture={enter}
                onBlurCapture={leave}
                aria-modal={modal}
                aria-label={title}
                data-base-ui-swipe-ignore=""
                data-detail-drawer=""
                className="fixed z-drawer bg-popover text-popover-foreground shadow-floating focus-visible:-outline-offset-2 lg:w-(--pane-width) lg:rounded-xl"
              >
                <div id={pane} className="flex h-full min-w-0 flex-col">
                  <div
                    data-drawer-header=""
                    className="flex shrink-0 items-center gap-1 border-b px-5"
                  >
                    <div className="mr-2 min-w-0 grow">{breadcrumb}</div>
                    {actions}
                    <DrawerCloseIcon label={labels.close} />
                  </div>
                  <Body key={itemKey}>{children}</Body>
                  {footer != null && footer !== false && (
                    <div data-drawer-footer="" className="shrink-0 border-t">
                      {footer}
                    </div>
                  )}
                </div>
                {!modal && (
                  <PaneHandle
                    side="start"
                    controls={pane}
                    tabIndex={0}
                    handle={resizeHandle()}
                  />
                )}
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </>
  )
}
