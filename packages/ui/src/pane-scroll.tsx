import { ScrollArea } from '@base-ui/react/scroll-area'
import type { ReactNode } from 'react'

export function PaneScroll({ children }: { children: ReactNode }) {
  return (
    <ScrollArea.Root className="min-h-0 w-full flex-1">
      <ScrollArea.Viewport
        data-pane-body=""
        className="h-full overscroll-contain focus-visible:-outline-offset-2"
      >
        <ScrollArea.Content data-pane-content="">{children}</ScrollArea.Content>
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
