import type { Message } from '@aster/i18n/panoramas'
import type { Choice } from '@aster/ui'
import type { Available } from './query'

export function choice({ id, name }: Available): Choice {
  return { kind: 'option', id, label: name }
}

export const directions = [
  ['ascending', 'panoGridAscending'],
  ['descending', 'panoGridDescending'],
] as const satisfies readonly (readonly [string, Message])[]

export const controls = {
  size: 'md',
  compact: 'sm',
  quiet: 'ghost',
  remove: 'X',
  add: 'Plus',
  filter: 'Funnel',
  sort: 'ArrowUpDown',
  group: 'Rows3',
} as const
