import type { OptionHue } from '@aster/tokens'
import type { IconName } from '@aster/ui/icons'

export type Choice =
  | {
      readonly kind: 'option'
      readonly id: string
      readonly label: string
      readonly hue?: OptionHue | undefined
      readonly variant?: 'subtle' | 'solid' | undefined
      readonly icon?: IconName | undefined
      readonly disabled?: boolean | undefined
    }
  | {
      readonly kind: 'person'
      readonly id: string
      readonly label: string
      readonly agent?: boolean | undefined
      readonly src?: string | undefined
    }

export type GridChoice = Omit<
  Extract<Choice, { kind: 'option' }>,
  'kind' | 'icon'
> & { hue: OptionHue }
export type GridPerson = {
  memberId: string
  name: string
  agent?: boolean | undefined
  src?: string | undefined
}
export type PickerItem = GridChoice | GridPerson | Choice

export function idOf(item: PickerItem) {
  return 'memberId' in item ? item.memberId : item.id
}

export function labelOf(item: PickerItem) {
  return 'memberId' in item ? item.name : item.label
}

export function filterChoices<T extends PickerItem>(
  items: readonly T[],
  query: string,
) {
  const needle = query.toLocaleLowerCase()
  return items.filter((item) =>
    labelOf(item).toLocaleLowerCase().includes(needle),
  )
}

export function chosenFirst(
  items: readonly Choice[],
  chosen: readonly Choice[],
) {
  if (!chosen.length) return items
  const ids = selectedIds(chosen.map(idOf))
  return [
    ...items.filter((item) => ids.has(item.id)),
    ...items.filter((item) => !ids.has(item.id)),
  ]
}

export function selectedIds(ids: readonly string[]) {
  return new Set(ids)
}

export function disabledChoice(
  item: PickerItem,
  removable?: ReadonlySet<string>,
) {
  return (
    'disabled' in item &&
    item.disabled === true &&
    removable?.has(item.id) !== true
  )
}

export function changedId(
  next: string | string[] | null,
  selected: readonly string[],
) {
  if (next === null) return undefined
  if (typeof next === 'string') return next
  return next.length > selected.length
    ? next.at(-1)
    : selected.find((id) => !next.includes(id))
}

export function visibleChoices(
  count: number,
  available: number | undefined,
  itemWidth: (index: number) => number | undefined,
  overflowWidth: (hidden: number) => number | undefined,
) {
  if (available === undefined || available <= 0) return 0
  let visible = 0
  let width = 0
  for (let index = 0; index < count; index++) {
    const item = itemWidth(index)
    if (item === undefined) break
    width += item
    if (width > available) break
    const hidden = count - index - 1
    const overflow = hidden ? overflowWidth(hidden) : 0
    // Fitting the last item may free more space than the item needs.
    if (overflow !== undefined && width + overflow <= available)
      visible = index + 1
  }
  return visible
}
