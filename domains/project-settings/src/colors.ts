import type { useMessages } from '@aster/i18n/field-settings'
import { optionHue, type SelectOption } from '@aster/ui'
import type { Option, Status } from './api'
import { same } from './changes'

export type Colored = Option | Status

export const colorName = (entry: Colored) =>
  'label' in entry ? entry.label : entry.name

export const sameList = (
  opened: readonly Colored[] | undefined,
  current: readonly Colored[] | undefined,
) => same(opened?.map(({ id }) => id) ?? [], current?.map(({ id }) => id) ?? [])

export function colorChoices(t: ReturnType<typeof useMessages>) {
  function swatch(color: Option['color'], label: string): SelectOption {
    return { value: color ?? '', label, hue: optionHue(color) }
  }
  const none = swatch(undefined, t('colorNone'))
  const items = [
    none,
    swatch('gray', t('colorGray')),
    swatch('red', t('colorRed')),
    swatch('orange', t('colorOrange')),
    swatch('yellow', t('colorYellow')),
    swatch('green', t('colorGreen')),
    swatch('teal', t('colorTeal')),
    swatch('blue', t('colorBlue')),
    swatch('purple', t('colorPurple')),
    swatch('pink', t('colorPink')),
    swatch('brown', t('colorBrown')),
  ]
  const selected = (color: Option['color']) =>
    items.find(({ value }) => color === value) ?? none
  return { items, selected }
}

export function withColor<T extends Colored>(
  { color: _old, ...entry }: T,
  color: Option['color'],
) {
  return { ...entry, ...(color !== undefined && { color }) }
}

// Renaming a choice never undoes another administrator's color change.
export function savedColor(
  opened: Colored | undefined,
  edited: Colored,
  current: Colored | undefined,
) {
  return opened && current && opened.color === edited.color
    ? current.color
    : edited.color
}

// The list is fixed for node workflows and children of a compound field.
export function savedColors<T extends Colored>(
  opened: readonly T[] | undefined,
  edited: readonly T[],
  current: readonly T[],
) {
  return current.map((item) => {
    const row = edited.find(({ id }) => id === item.id)
    const original = opened?.find(({ id }) => id === item.id)
    return row ? withColor(item, savedColor(original, row, item)) : item
  })
}
