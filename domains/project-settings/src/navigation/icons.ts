import type { Message } from '@aster/i18n/project-settings'
import type { EntryIconKey } from '@aster/ui'

// How a person reads the symbols. A symbol without a line does not compile.
const names: Readonly<Record<EntryIconKey, Message>> = {
  layers: 'iconLayers',
  list: 'iconList',
  board: 'iconBoard',
  box: 'iconBox',
  bookmark: 'iconBookmark',
  clipboard: 'iconClipboard',
}
export const iconText = (icon: EntryIconKey) => names[icon]
export const allIcons = [
  'layers',
  'list',
  'board',
  'box',
  'bookmark',
  'clipboard',
] as const satisfies readonly EntryIconKey[]
