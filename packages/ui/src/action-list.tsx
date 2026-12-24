import { CircleAlert } from '@aster/ui/icons'
import { useId, type ReactNode } from 'react'
import { SectionTitle } from './block'
import { RowActionButton } from './controls'
import { followLink, type NavTarget } from './nav-target'
import { useRowFocus } from './row-focus'
import { SpinnerArc } from './spinner'

export type ActionRow = {
  readonly id: string
  readonly mark?: ReactNode
  readonly name: string
  readonly detail?: string | undefined
  // The name leads there.
  readonly to?: NavTarget | undefined
  // Without an action, the row only shows something.
  readonly actionLabel?: string | undefined
  readonly actionAriaLabel?: string | undefined
  readonly pending?: string | undefined
  readonly error?: string | undefined
  readonly onAction?: (() => void) | undefined
}

export type ActionListProps = {
  readonly label: string
  readonly title?: string | undefined
  // The level of the title in the page.
  readonly level?: 2 | 3
  readonly rows: readonly ActionRow[]
  readonly empty?: ReactNode
  readonly footer?: ReactNode
}

const frame =
  'overflow-hidden rounded-md border border-border bg-card text-card-foreground focus-visible:-outline-offset-2'

function ActionItem({
  row,
  attach,
  onEnter,
  onLeave,
}: {
  readonly row: ActionRow
  readonly attach: (element: HTMLButtonElement | null) => void
  readonly onEnter: () => void
  readonly onLeave: () => void
}) {
  const errorId = useId()
  const { to } = row
  const busy = row.pending !== undefined
  const hasError = row.error !== undefined
  return (
    <li className="flex min-h-control-xl items-start gap-3 px-4 py-2">
      {row.mark != null && row.mark !== false && (
        <span className="flex h-control-sm w-6 shrink-0 items-center justify-center text-muted-foreground">
          {row.mark}
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-h-control-sm items-center text-body font-medium wrap-anywhere text-foreground">
          {to ? (
            <a
              href={to.href}
              onClick={followLink(to, null)}
              className="flex min-h-6 min-w-6 items-center rounded-sm hover:underline"
            >
              {row.name}
            </a>
          ) : (
            row.name
          )}
        </span>
        {row.detail !== undefined && (
          <span className="min-w-0 text-caption wrap-anywhere text-muted-foreground tabular-nums">
            {row.detail}
          </span>
        )}
        {hasError && (
          <p
            id={errorId}
            role="alert"
            className="flex min-w-0 items-start gap-1.5 text-caption wrap-anywhere text-destructive-text"
          >
            <span className="mt-0.5 shrink-0">
              <CircleAlert size="sm" />
            </span>
            <span>{row.error}</span>
          </p>
        )}
      </div>
      <div className="flex min-h-control-sm shrink-0 items-center gap-2">
        {row.pending !== undefined && (
          <output className="inline-flex shrink-0 items-center gap-1.5 text-caption text-muted-foreground">
            <SpinnerArc size="sm" />
            <span>{row.pending}</span>
          </output>
        )}
        {row.actionLabel !== undefined && (
          <RowActionButton
            attach={attach}
            label={row.actionLabel}
            ariaLabel={row.actionAriaLabel}
            description={hasError ? errorId : undefined}
            busy={busy}
            onFocus={onEnter}
            onBlur={onLeave}
            onClick={() => {
              if (!busy) row.onAction?.()
            }}
          />
        )}
      </div>
    </li>
  )
}

// Rows with one trailing action, inline busy/error feedback, and focus recovery on removal.
export function ActionList({
  label,
  title,
  level = 2,
  rows,
  empty,
  footer,
}: ActionListProps) {
  const {
    list,
    empty: emptyRef,
    attach,
    enter,
    leave,
  } = useRowFocus(rows.map((row) => row.id))
  const body =
    rows.length === 0 ? (
      <section
        ref={emptyRef}
        tabIndex={-1}
        aria-label={label}
        className="focus-visible:-outline-offset-2"
      >
        {typeof empty === 'string' ? (
          <p className="rounded-md border border-border bg-card px-4 py-3 text-body text-muted-foreground">
            {empty}
          </p>
        ) : (
          empty
        )}
      </section>
    ) : (
      <ul
        ref={list}
        tabIndex={-1}
        aria-label={label}
        data-action-list=""
        className={frame}
      >
        {rows.map((row, index) => (
          <ActionItem
            key={row.id}
            row={row}
            attach={attach(row.id)}
            onEnter={enter(row.id, index)}
            onLeave={leave(row.id)}
          />
        ))}
      </ul>
    )
  if (title === undefined && (footer === undefined || footer === false))
    return body
  return (
    <div className="flex flex-col gap-2">
      {title !== undefined && (
        <SectionTitle level={level}>{title}</SectionTitle>
      )}
      {body}
      {footer != null && footer !== false && (
        <div className="flex">{footer}</div>
      )}
    </div>
  )
}
