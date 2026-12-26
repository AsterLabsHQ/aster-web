import type { ReactNode } from 'react'
import { Glyph } from './glyph'
import type { IconName } from './icons'

// Says that something on this page waits for a decision, and offers it.
export function NoticeBar({
  label,
  icon,
  text,
  detail,
  error,
  children,
}: {
  // Names the region for assistive technology.
  readonly label: string
  readonly icon: IconName
  readonly text: string
  readonly detail?: string | undefined
  readonly error?: ReactNode
  // The buttons.
  readonly children: ReactNode
}) {
  return (
    <section
      aria-label={label}
      className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card px-4 py-3 text-card-foreground"
    >
      <span className="shrink-0 text-muted-foreground">
        <Glyph name={icon} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{text}</p>
        {detail !== undefined && (
          <p className="text-caption text-muted-foreground">{detail}</p>
        )}
        {error}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </section>
  )
}
