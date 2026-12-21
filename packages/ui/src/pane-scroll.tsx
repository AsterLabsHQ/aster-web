import { ScrollArea } from '@base-ui/react/scroll-area'
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

export type PaneScrollViewport = {
  readonly viewport: HTMLDivElement
  readonly content: HTMLDivElement
  readonly subscribe: (listener: () => void) => () => void
}

const PaneScrollContext = createContext<PaneScrollViewport | null>(null)

export function usePaneScroll() {
  return useContext(PaneScrollContext)
}

function createScrollListeners() {
  const listeners = new Set<() => void>()
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    notify: () => {
      for (const listener of listeners) listener()
    },
  }
}

export function PaneScroll({ children }: { children: ReactNode }) {
  const [scroll] = useState(createScrollListeners)
  const [pane, setPane] = useState<PaneScrollViewport | null>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const view = viewport.current
    const body = content.current
    if (view && body)
      setPane({ viewport: view, content: body, subscribe: scroll.subscribe })
  }, [scroll])
  return (
    <ScrollArea.Root className="min-h-0 w-full flex-1">
      <ScrollArea.Viewport
        ref={viewport}
        onScrollCapture={scroll.notify}
        data-pane-body=""
        className="h-full overscroll-contain focus-visible:-outline-offset-2"
      >
        <ScrollArea.Content ref={content} data-pane-content="">
          <PaneScrollContext.Provider value={pane}>
            {children}
          </PaneScrollContext.Provider>
        </ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar className="flex w-2 justify-center">
        <ScrollArea.Thumb
          data-pane-thumb=""
          className="w-1 rounded-xs bg-scrollbar-thumb hover:bg-scrollbar-thumb-hover"
        />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  )
}
