import type { IconName } from './icons'
import { Glyph } from './glyph'

// The symbols that a project can give an entry of its navigation.
const names = {
  layers: 'Layers',
  list: 'List',
  board: 'SquareKanban',
  box: 'Box',
  bookmark: 'Bookmark',
  clipboard: 'Clipboard',
} as const satisfies Record<string, IconName>
export type EntryIconKey = keyof typeof names

// An entry without a symbol of its own shows the layers.
export const entryIconName = (icon: EntryIconKey = 'layers'): IconName =>
  names[icon]

export function EntryIcon({
  icon,
}: {
  readonly icon: EntryIconKey | undefined
}) {
  return <Glyph name={entryIconName(icon)} size="md" />
}
