import type { WorkItemType } from '@aster/tokens'
import { useId, type RefObject, type ReactNode } from 'react'
import { CountBadge, type CountBadgeProps } from './badge'
import { TypeIcon } from './type-icon'

export type BlockProps = {
  title: string
  description?: string | undefined
  level?: 2 | 3
  type?: WorkItemType
  count?: {
    readonly value: number
    readonly label: string
    readonly format: CountBadgeProps['format']
  }
  actions?: ReactNode
  padding?: 'none' | 'md'
  children: ReactNode
}

export function SectionTitle({
  id,
  target,
  level,
  children,
}: {
  id?: string | undefined
  target?: RefObject<HTMLHeadingElement | null> | undefined
  level: 2 | 3
  children: ReactNode
}) {
  if (target)
    return level === 2 ? (
      <h2 id={id} ref={target} tabIndex={-1} className="min-w-0 text-title-sm">
        {children}
      </h2>
    ) : (
      <h3 id={id} ref={target} tabIndex={-1} className="min-w-0 text-title-sm">
        {children}
      </h3>
    )
  return level === 2 ? (
    <h2 id={id} className="min-w-0 text-title-sm">
      {children}
    </h2>
  ) : (
    <h3 id={id} className="min-w-0 text-title-sm">
      {children}
    </h3>
  )
}

export function Block({
  title,
  description,
  level = 2,
  type,
  count,
  actions,
  padding = 'md',
  children,
}: BlockProps) {
  const heading = useId()
  return (
    <section
      aria-labelledby={heading}
      className="flex h-full min-w-0 flex-col rounded-md border border-border bg-card text-card-foreground"
    >
      <header className="flex h-control-xl shrink-0 items-center gap-2 px-4">
        {type && <TypeIcon type={type} size="lg" />}
        <SectionTitle id={heading} level={level}>
          <span className="block truncate">{title}</span>
          {count && count.value > 0 && (
            <span className="sr-only">{count.label}</span>
          )}
        </SectionTitle>
        {count && <CountBadge count={count.value} format={count.format} />}
        {actions != null && (
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {actions}
          </div>
        )}
      </header>
      <div
        data-block-flush={padding === 'none' ? '' : undefined}
        className={
          padding === 'md'
            ? 'flex min-w-0 grow flex-col px-4 pb-4'
            : 'flex min-w-0 grow flex-col'
        }
      >
        {description !== undefined && (
          <p className="mb-4 text-body-lg text-muted-foreground">
            {description}
          </p>
        )}
        {children}
      </div>
    </section>
  )
}
