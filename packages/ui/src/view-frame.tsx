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
