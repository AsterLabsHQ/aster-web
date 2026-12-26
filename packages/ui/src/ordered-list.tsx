import type { MouseEvent } from 'react'
import type { IconName } from './icons'
import { RowActionButton } from './controls'
import { Glyph } from './glyph'
import { IconButton } from './icon-button'
import { ReorderList, type ReorderLabels } from './reorder-list'

export type OrderedRow = {
  readonly id: string
  readonly name: string
  readonly icon: IconName
  // Each stands by itself, so no language has to join them.
  readonly details: readonly string[]
  readonly actionLabel: string
  readonly actionAriaLabel: string
  readonly onAction: (event: MouseEvent<HTMLButtonElement>) => void
  readonly removeLabel: string
  readonly onRemove: (event: MouseEvent<HTMLButtonElement>) => void
}

export type OrderedListProps = {
  readonly label: string
  readonly rows: readonly OrderedRow[]
  readonly labels: ReorderLabels
  // The rows wait for the last change.
  readonly busy: boolean
  // Why the last change did not go through.
  readonly error?: string | undefined
  readonly onReorder: (ids: readonly string[]) => void
}

const ignore = () => undefined

function Detail({ text }: { readonly text: string }) {
  return (
    <span className="text-body wrap-anywhere text-muted-foreground">
      {text}
    </span>
  )
}

// Things in an order that people set by hand, each with an action and a way to remove it.
export function OrderedList({
  label,
  rows,
  labels,
  busy,
  error,
  onReorder,
}: OrderedListProps) {
  return (
    <section
      aria-label={label}
      className="rounded-md border border-border bg-card p-2 text-card-foreground"
    >
      <ReorderList
        items={rows.map((row) => ({ ...row, disabled: busy }))}
        labels={labels}
        onReorder={(next) => {
          onReorder(next.map(({ id }) => id))
        }}
        renderRow={(row) => (
          <>
            <span className="flex w-6 shrink-0 items-center justify-center text-muted-foreground">
              <Glyph name={row.icon} size="sm" />
            </span>
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="text-body font-medium wrap-anywhere">
                {row.name}
              </span>
              {row.details.map((detail) => (
                <Detail key={detail} text={detail} />
              ))}
            </span>
            <RowActionButton
              label={row.actionLabel}
              ariaLabel={row.actionAriaLabel}
              busy={busy}
              onFocus={ignore}
              onBlur={ignore}
              onClick={row.onAction}
            />
            <IconButton
              icon="X"
              label={row.removeLabel}
              disabled={busy}
              onClick={row.onRemove}
            />
          </>
        )}
      />
      {error !== undefined && (
        <p
          role="alert"
          className="px-2 py-1 text-caption wrap-anywhere text-destructive-text"
        >
          {error}
        </p>
      )}
    </section>
  )
}
