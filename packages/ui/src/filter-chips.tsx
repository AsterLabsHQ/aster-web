import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import { TooltipPortal } from './tooltip'
import { useClippedText } from './use-clipped-text'

const quickChip = cva(
  'inline-flex h-control-sm max-w-full min-w-6 shrink-0 cursor-pointer items-center rounded-sm border px-2 text-body whitespace-nowrap focus-visible:-outline-offset-2 motion-safe:transition-colors motion-safe:duration-fast',
  {
    variants: {
      pressed: {
        true: 'border-selected-foreground bg-selected text-selected-foreground hover:bg-selected-hover',
        false:
          'border-transparent bg-muted text-foreground hover:bg-muted-hover',
      },
    },
  },
)

type QuickFilter = { readonly id: string; readonly name: string }

function QuickChip({
  item,
  pressed,
  onToggle,
}: {
  item: QuickFilter
  pressed: boolean
  onToggle: (id: string) => void
}) {
  const { room, clipped, probe } = useClippedText(item.name)
  function toggle() {
    onToggle(item.id)
  }
  return (
    <Tooltip.Root disabled={!clipped}>
      <Tooltip.Trigger
        type="button"
        aria-pressed={pressed}
        onClick={toggle}
        className={quickChip({ pressed })}
      >
        <span ref={room} className="relative min-w-0 truncate">
          {probe}
          {item.name}
        </span>
      </Tooltip.Trigger>
      {clipped && <TooltipPortal content={item.name} />}
    </Tooltip.Root>
  )
}

type QuickFilterChipsProps = {
  readonly label: string
  readonly items: readonly QuickFilter[]
  readonly selected: readonly string[]
  readonly onToggle: (id: string) => void
}

function Chips({
  items,
  selected,
  onToggle,
}: Omit<QuickFilterChipsProps, 'label'>) {
  return items.map((item) => (
    <QuickChip
      key={item.id}
      item={item}
      pressed={selected.includes(item.id)}
      onToggle={onToggle}
    />
  ))
}

// APG toggle buttons. The group scrolls natively beside the search field.
export function QuickFilterChips({
  label,
  items,
  selected,
  onToggle,
}: QuickFilterChipsProps) {
  if (!items.length) return null
  return (
    <fieldset
      aria-label={label}
      data-aster-scroll=""
      className="flex h-control-xl max-w-1/3 min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden"
    >
      <Chips items={items} selected={selected} onToggle={onToggle} />
    </fieldset>
  )
}

// The same buttons above a list, in the column of its rows.
export function ListFilterChips({
  label,
  items,
  selected,
  onToggle,
}: QuickFilterChipsProps) {
  if (!items.length) return null
  return (
    <fieldset
      aria-label={label}
      className="mx-auto flex w-full max-w-240 min-w-0 shrink-0 flex-wrap items-center gap-1 px-4 pt-4"
    >
      <Chips items={items} selected={selected} onToggle={onToggle} />
    </fieldset>
  )
}
