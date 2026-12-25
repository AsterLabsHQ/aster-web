import { cva } from 'class-variance-authority'
import type { FocusEvent, ReactNode, Ref } from 'react'
import { useDensity } from './scope'
import { Skeleton } from './skeleton'
import type { Part } from './board-data'

const cardSpace = cva('w-full', {
  variants: {
    density: { compact: 'pb-1.5', comfortable: 'pb-2' },
    loading: { true: 'h-(--grid-height) overflow-hidden' },
    position: {
      true: 'absolute top-0 translate-y-(--row-y)',
      false: 'relative',
    },
  },
})

// Takes the space of a card, to measure it.
export function CardProbe({
  ref,
  children,
}: {
  ref: Ref<HTMLDivElement>
  children?: ReactNode
}) {
  const density = useDensity()
  return (
    <div ref={ref} className={cardSpace({ density })}>
      {children}
    </div>
  )
}

export function Placeholder() {
  return (
    <div
      className={
        useDensity() === 'compact'
          ? 'flex flex-col gap-1.5 rounded-md border border-border bg-card p-2'
          : 'flex flex-col gap-2 rounded-md border border-border bg-card p-3'
      }
    >
      <div className="w-20">
        <Skeleton shape="text" size="md" />
      </div>
      <div className="flex flex-col gap-1">
        <Skeleton shape="text" size="sm" />
        <Skeleton shape="text" size="sm" />
      </div>
      <div className="w-2/3">
        <Skeleton shape="text" size="md" />
      </div>
      <Skeleton shape="circle" size="md" />
    </div>
  )
}

export const roles = { column: 'listbox', card: 'option' } as const

type WindowPartProps = Part & { flow: boolean } & (
    | {
        role: 'listbox'
        label: string
        active: boolean
        activeDescendant: string | undefined
        onFocus: (event: FocusEvent<HTMLDivElement>) => void
        onBlur: (event: FocusEvent<HTMLDivElement>) => void
      }
    | {
        role: 'option'
        label: string | undefined
        loading: boolean
        opened: boolean
        active: boolean
        selected: boolean
        count: number
        index: number
        id: string
      }
  )

export function WindowPart(part: WindowPartProps) {
  const { ref } = part
  const density = useDensity()
  const position = !part.flow
  const loading = part.role === roles.card && part.loading
  if (part.role === 'listbox')
    return (
      <div
        role={part.role}
        ref={ref}
        data-aster-scroll={part.flow ? undefined : ''}
        data-board-list=""
        className={
          part.flow
            ? 'w-full'
            : 'min-h-0 flex-1 overflow-x-hidden overflow-y-auto'
        }
        aria-label={part.label}
        aria-multiselectable
        aria-activedescendant={part.activeDescendant}
        tabIndex={part.active ? 0 : -1}
        onFocus={part.onFocus}
        onBlur={part.onBlur}
      >
        {part.children}
      </div>
    )
  return (
    <div
      role={part.role}
      ref={ref}
      id={part.id}
      data-index={part.index}
      data-active={part.active ? '' : undefined}
      aria-label={part.label}
      aria-posinset={part.index + 1}
      aria-setsize={part.count}
      aria-selected={part.selected}
      aria-current={part.opened || undefined}
      className={cardSpace({ density, position, loading })}
    >
      {part.children}
    </div>
  )
}
