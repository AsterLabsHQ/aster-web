import { visibleChoices } from './picker-items'

export type ViewBarItem = {
  readonly id: string
  readonly name: string
  readonly personal?: boolean | undefined
  readonly stale?: boolean | undefined
}

// Reserve the first tab and the current one before filling in the others.
// The visible tabs and the overflow choices still follow the caller's order.
export function fitViews(
  items: readonly ViewBarItem[],
  value: string,
  widths: ReadonlyMap<number | null, number>,
) {
  const current = items.findIndex((item) => item.id === value)
  const order = items.map((_, index) => widths.get(index))
  if (current > 1) {
    order.splice(current, 1)
    order.splice(1, 0, widths.get(current))
  }
  const count = visibleChoices(
    items.length,
    widths.get(null),
    (index) => order.at(index),
    () => widths.get(-1),
  )
  const keep = Math.max(current > 0 ? 2 : 1, count)
  const end = current >= keep ? keep - 1 : keep
  return {
    visible: items.filter((_, index) => index < end || index === current),
    hidden: items.filter((_, index) => index >= end && index !== current),
  }
}
