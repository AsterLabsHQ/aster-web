import { ArrowUp } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { cn } from './cn'
import { CountBadge } from './badge'

export function GridHeaderLabel({
  children,
  sort,
  onSort,
  disabled,
  align,
}: {
  children: string
  sort: 'ascending' | 'descending' | undefined
  onSort?: (() => void) | undefined
  disabled?: boolean
  align?: 'start' | 'end' | undefined
}) {
  const label = (
    <>
      <span className="min-w-0 truncate">{children}</span>
      {sort !== undefined && (
        <span
          aria-hidden="true"
          data-grid-sort=""
          className={cn(
            'inline-flex shrink-0 motion-safe:transition-transform motion-safe:duration-fast motion-safe:ease-enter',
            sort === 'descending' && 'rotate-180',
          )}
        >
          <ArrowUp size="xs" />
        </span>
      )}
    </>
  )
  if (!onSort) return label
  return (
    <BaseButton
      tabIndex={-1}
      disabled={disabled}
      onClick={onSort}
      className={cn(
        'flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1 hover:text-foreground',
        align === 'end' && 'justify-end',
      )}
    >
      {label}
    </BaseButton>
  )
}

export function GridCount({
  count,
  format,
  label,
}: {
  count: number
  format: (n: number, capped: boolean) => string
  label: string
}) {
  return (
    <>
      {count === 0 ? (
        <span
          aria-hidden="true"
          className="text-caption text-muted-foreground tabular-nums"
        >
          {format(count, false)}
        </span>
      ) : (
        <CountBadge count={count} format={format} max={count} />
      )}
      <span className="sr-only">{label}</span>
    </>
  )
}
