import type { ReactNode } from 'react'
import { cn } from './cn'

export function ViewFrame({
  fill,
  narrow,
  edgeToEdge,
  toolbar,
  footer,
  children,
}: {
  fill?: boolean
  narrow?: boolean
  edgeToEdge?: boolean
  toolbar?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 bg-background',
        fill === true ? 'h-full' : 'h-dvh',
        toolbar !== undefined && edgeToEdge !== true && 'p-4',
        narrow === true && 'max-w-120',
      )}
    >
      {toolbar !== undefined && edgeToEdge === true ? (
        <div className="px-4 pt-4">{toolbar}</div>
      ) : (
        toolbar
      )}
      <div className="min-h-0 flex-1">{children}</div>
      {footer}
    </div>
  )
}

// What a view shows, above it.
export function ViewFilters({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>
}

// A field among the filters, as wide as the search beside it.
export function ViewFilter({ children }: { children: ReactNode }) {
  return <div className="w-50 max-w-full min-w-0">{children}</div>
}

// What a page shows below its header when the page itself scrolls.
export function PageBody({
  narrow,
  children,
}: {
  narrow?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn('flex flex-col gap-3 p-4', narrow === true && 'max-w-120')}
    >
      {children}
    </div>
  )
}
