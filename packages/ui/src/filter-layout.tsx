import type { ReactNode } from 'react'

export function FilterLayout({
  head,
  children,
  foot,
  hint,
}: {
  head?: ReactNode
  children: ReactNode
  foot?: ReactNode
  hint?: string | undefined
}) {
  return (
    <div className="flex min-h-0 flex-col" data-filter-panel="">
      {Boolean(head) && (
        <div className="shrink-0 px-4 pt-3">
          <div className="w-56 max-w-full">{head}</div>
        </div>
      )}
      <div
        data-aster-scroll=""
        className="flex min-h-0 flex-col gap-3 overflow-y-auto px-2 py-3"
      >
        {children}
      </div>
      {(Boolean(foot) || hint !== undefined) && (
        <div className="shrink-0 border-t border-border-subtle px-4 py-2">
          {Boolean(foot) && (
            <div
              data-filter-actions=""
              className="flex flex-wrap items-center gap-1"
            >
              {foot}
            </div>
          )}
          {hint !== undefined && (
            <output className="text-caption text-muted-foreground">
              {hint}
            </output>
          )}
        </div>
      )}
    </div>
  )
}

export function FilterGroupBox({
  match,
  remove,
  children,
  add,
}: {
  match: ReactNode
  remove?: ReactNode
  children: ReactNode
  add: ReactNode
}) {
  return (
    <div className="relative flex shrink-0 flex-col gap-3 rounded-md bg-sunken p-2">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-md border border-border-subtle"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="w-56 min-w-0">{match}</div>
        {remove}
      </div>
      {children}
      <div data-filter-actions="">{add}</div>
    </div>
  )
}

export function FilterRow({
  field,
  operator,
  value,
  remove,
  grouped,
  invalid = false,
  enter,
}: {
  field: ReactNode
  operator?: ReactNode
  value?: ReactNode
  remove?: ReactNode
  grouped: boolean
  invalid?: boolean
  enter: boolean
}) {
  return (
    <div
      data-filter-row=""
      data-enter={enter || undefined}
      className={
        grouped
          ? 'grid shrink-0 items-start gap-2'
          : 'grid shrink-0 items-start gap-2 px-2'
      }
    >
      <div
        className={
          invalid
            ? 'flex min-h-control-md min-w-0 items-center text-destructive-text'
            : 'min-w-0'
        }
      >
        {field}
      </div>
      <div className="min-w-0">{operator}</div>
      <div data-filter-value="" className="min-w-0">
        {value}
      </div>
      <div data-filter-remove="" className="flex h-control-md items-center">
        {remove}
      </div>
    </div>
  )
}

export function FilterValuePair({
  first,
  second,
}: {
  first: ReactNode
  second?: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start gap-1">
      <div className="min-w-0 flex-1">{first}</div>
      {Boolean(second) && <div className="w-26 min-w-0">{second}</div>}
    </div>
  )
}

export function FilterEnd({ children }: { children: ReactNode }) {
  return <div className="ml-auto">{children}</div>
}
