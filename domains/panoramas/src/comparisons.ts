import type { Message } from '@aster/i18n/panoramas'
import type { OperationsKind, PanoramaFilter } from './data/api'
type Operator = Extract<PanoramaFilter, { fieldId: string }>['operator']

const equality = ['eq', 'ne'] as const
const present = ['is_empty', 'is_set'] as const
export function operators(kind: OperationsKind): readonly Operator[] {
  switch (kind) {
    case 'number':
    case 'percentage':
    case 'date':
      return [...equality, 'lt', 'lte', 'gt', 'gte', ...present]
    case 'boolean':
    case 'select':
      return [...equality, ...present]
    case 'text':
      return ['contains', ...equality, ...present]
  }
}
export function label(operator: Operator): Message {
  switch (operator) {
    case 'eq':
      return 'panoGridEq'
    case 'ne':
      return 'panoGridNe'
    case 'contains':
      return 'panoGridContains'
    case 'lt':
      return 'panoGridLt'
    case 'lte':
      return 'panoGridLte'
    case 'gt':
      return 'panoGridGt'
    case 'gte':
      return 'panoGridGte'
    case 'is_empty':
      return 'panoGridEmpty'
    case 'is_set':
      return 'panoGridSet'
  }
}

// A rounded JSON number would ask for a different set of items.
export function decimal(text: string) {
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) return
  const number = Number(text)
  if (!Number.isFinite(number)) return
  const plain = text
    .replace(/^[+-]/, '')
    .replace(/^0+(?=\d)/, '')
    .replace(/^\./, '0.')
  const trimmed = plain.includes('.') ? plain.replace(/\.?0+$/, '') : plain
  if (trimmed === String(Math.abs(number))) return number
  return
}

export const booleans = [
  ['true', 'itemsYes'],
  ['false', 'itemsNo'],
] as const satisfies readonly (readonly [string, Message])[]

export const matches = [
  ['all', 'panoGridAll'],
  ['any', 'panoGridAny'],
] as const satisfies readonly (readonly [string, Message])[]
