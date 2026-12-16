import type { ReactNode } from 'react'
import { cn } from './cn'

type Layout = { children: ReactNode; className?: string }
export function Stack({ children, className }: Layout) {
  return <div className={cn('flex flex-col', className)}>{children}</div>
}
export function Inline({ children, className }: Layout) {
  return <div className={cn('flex flex-wrap', className)}>{children}</div>
}
export function Grid({ children, className }: Layout) {
  return <div className={cn('grid', className)}>{children}</div>
}
export function Box({ children, className }: Layout) {
  return <div className={className}>{children}</div>
}

export function Page({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-outline/30 bg-surface p-8 shadow-sm">
        {children}
      </div>
    </main>
  )
}
export function Heading({ children }: { children: ReactNode }) {
  return (
    <h1 className="text-4xl font-semibold tracking-tight text-ink">
      {children}
    </h1>
  )
}
export function Description({ children }: { children: ReactNode }) {
  return <p className="text-base leading-relaxed text-secondary">{children}</p>
}
