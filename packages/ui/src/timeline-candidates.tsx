import type { OptionHue } from '@aster/tokens'
import { Button as BaseButton } from '@base-ui/react/button'
import type { MouseEvent } from 'react'
import { Input } from './controls'
import { Spinner } from './spinner'
import { Tag } from './tag'
import { cn } from './cn'

type Candidate = {
  readonly barId: string
  readonly title: string
  readonly typeLabel: string
  readonly typeHue: OptionHue
  readonly disabledReason?: string | undefined
}
export function TimelineCandidateFilter({
  label,
  query,
  onQuery,
  phase,
  searchingText,
}: {
  label: string
  query: string
  onQuery: (value: string) => void
  phase: 'searching' | 'ready' | 'failed'
  searchingText: string
}) {
  return (
    <div className="relative text-body">
      <Input label={label} value={query} onChange={onQuery} />
      {phase === 'searching' && (
        <span className="pointer-events-none absolute top-0 right-0 text-muted-foreground">
          <Spinner label={searchingText} size="sm" />
        </span>
      )}
    </div>
  )
}
export function TimelineCandidates({
  items,
  phase,
  labels,
  onPick,
}: {
  items: readonly Candidate[]
  phase: 'searching' | 'ready' | 'failed'
  labels: { readonly searchErrorText: string; readonly noResultsText: string }
  onPick: (barId: string, focusVisible: boolean) => void
}) {
  function row(item: Candidate) {
    function pick(event: MouseEvent<HTMLButtonElement>) {
      onPick(item.barId, event.detail === 0)
    }
    return (
      <BaseButton
        type="button"
        key={item.barId}
        disabled={item.disabledReason !== undefined}
        onClick={pick}
        className="flex w-full cursor-pointer flex-col gap-1 rounded-sm px-2 py-1.5 text-left text-body hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-disabled:cursor-not-allowed data-disabled:text-muted-foreground"
      >
        <span className="flex w-full min-w-0 items-center gap-2">
          <Tag hue={item.typeHue}>{item.typeLabel}</Tag>
          <span className="min-w-0 grow wrap-anywhere">{item.title}</span>
        </span>
        {item.disabledReason !== undefined && (
          <span className="text-caption text-muted-foreground">
            {item.disabledReason}
          </span>
        )}
      </BaseButton>
    )
  }
  const failed = phase === 'failed'
  return (
    <div className="mt-2 max-h-60 overflow-auto">
      {items.length === 0 && phase !== 'searching' && (
        <output
          className={cn(
            'block px-2 py-1 text-caption',
            failed ? 'text-destructive-text' : 'text-muted-foreground',
          )}
        >
          {failed ? labels.searchErrorText : labels.noResultsText}
        </output>
      )}
      {items.map(row)}
    </div>
  )
}
