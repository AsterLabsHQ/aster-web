import { Fragment, type ReactNode } from 'react'

// A few short facts about what the page shows, beside its state.
export function FactLine({
  mark,
  facts,
  action,
}: {
  readonly mark?: ReactNode
  readonly facts: readonly string[]
  readonly action?: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-body text-muted-foreground tabular-nums">
      {mark}
      {facts.map((fact) => (
        <Fragment key={fact}>
          <span className="min-w-0 wrap-anywhere">{fact}</span>
        </Fragment>
      ))}
      {action != null && <div className="ml-auto shrink-0">{action}</div>}
    </div>
  )
}
