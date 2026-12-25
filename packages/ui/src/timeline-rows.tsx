import { cva } from 'class-variance-authority'
import type { ReactNode, Ref } from 'react'

const timelineRow = cva(
  'absolute top-0 left-0 block w-full translate-y-(--lane-y) border-b',
  {
    variants: {
      size: {
        item: 'h-(--row-h)',
        group: '',
        lane: 'h-(--lane-height)',
      },
      layer: {
        surface: 'border-border-subtle',
        content: 'border-transparent has-data-schedule-draft:z-sticky',
      },
    },
    compoundVariants: [
      { layer: 'surface', size: 'group', className: 'bg-sunken' },
    ],
  },
)

type RowSize = 'item' | 'group' | 'lane'

export function TimelineRowSurface({
  opened = false,
  ref,
  index,
  size,
  active,
}: {
  opened?: boolean | undefined
  ref: Ref<HTMLDivElement>
  index: number
  size: RowSize
  active: boolean
}) {
  return (
    <div
      ref={ref}
      data-timeline-surface={index}
      data-opened={opened ? '' : undefined}
      data-timeline-group={size === 'group' ? '' : undefined}
      data-active={active ? '' : undefined}
      className={timelineRow({ size, layer: 'surface' })}
    />
  )
}

export function TimelineRowPart({
  opened = false,
  ref,
  index,
  label,
  size,
  active,
  busy,
  children,
}: {
  opened?: boolean | undefined
  ref?: Ref<HTMLTableRowElement>
  index: number
  label?: string | undefined
  size: RowSize
  active: boolean
  busy: boolean
  children: ReactNode
}) {
  const group = size === 'group'
  return (
    <tr
      ref={ref}
      data-index={index}
      data-timeline-row=""
      aria-current={opened || undefined}
      data-timeline-group={group ? '' : undefined}
      data-active={active ? '' : undefined}
      aria-rowindex={index + 1}
      aria-label={label}
      aria-busy={busy}
      className={timelineRow({ size, layer: 'content' })}
    >
      {children}
    </tr>
  )
}

export function TimelineRowPlaceholder({ children }: { children?: ReactNode }) {
  return (
    <td aria-colindex={1} className="flex h-full items-center px-3">
      {children !== undefined ? (
        <div className="w-70">{children}</div>
      ) : (
        <span />
      )}
    </td>
  )
}
