import type { Message } from '@aster/i18n/panoramas'
import type { ViewFilter, ViewQuery, ViewSort } from '@aster/view-query'
import type {
  Column,
  OperationsKind,
  PanoramaFilter,
  PanoramaQuery,
} from '../data/api'

import { decimal, operators } from '../comparisons'

// The server takes one order and one grouping. It compares choice labels across projects.
type Leaf = Extract<PanoramaFilter, { fieldId: string }>
type Operator = Leaf['operator']
export type Rule = {
  readonly id: string
  readonly fieldId: string
  readonly kind: OperationsKind
  readonly operator: Operator
  readonly text: string
}
export type Query = Pick<ViewQuery, 'text'> & {
  readonly match: ViewFilter['match']
  readonly rules: readonly Rule[]
  readonly sort: ViewSort | undefined
  readonly group: string | undefined
  readonly skip: boolean
}
export const initial: Query = {
  text: '',
  match: 'all',
  rules: [],
  sort: undefined,
  group: undefined,
  skip: false,
}

export type Available = Column & { readonly operationsKind: OperationsKind }
export function available(columns: readonly Column[]) {
  return columns.filter(
    (column): column is Available => column.operationsKind !== undefined,
  )
}

export function ruleFor(id: string, column: Available): Rule {
  const kind = column.operationsKind
  return {
    id,
    fieldId: column.id,
    kind,
    operator: kind === 'text' ? 'contains' : 'eq',
    text: kind === 'boolean' ? 'true' : '',
  }
}

export function predicate({
  fieldId,
  operator,
  kind,
  text,
}: Rule): Leaf | undefined {
  if (operator === 'is_set' || operator === 'is_empty')
    return { fieldId, operator }
  if (text === '' || !operators(kind).includes(operator)) return
  switch (kind) {
    case 'boolean':
      return { fieldId, operator, value: text === 'true' }
    case 'number':
    case 'percentage': {
      const value = decimal(text)
      return value === undefined ? undefined : { fieldId, operator, value }
    }
    case 'date':
    case 'select':
    case 'text':
      return { fieldId, operator, value: text }
  }
}

export function usesDefaults(query: Query) {
  return (
    !query.skip &&
    !query.sort &&
    query.group === undefined &&
    query.rules.length === 0
  )
}

export function requestFor(
  { text, sort, group, match, rules, skip }: Query,
  columns: readonly Available[],
): PanoramaQuery | Message {
  if (Array.from(text).length > 200) return 'panoGridLong'
  function has(id: string | undefined, kind?: OperationsKind) {
    return (
      id === undefined ||
      columns.some(
        (column) =>
          column.id === id &&
          (kind === undefined || column.operationsKind === kind),
      )
    )
  }
  if (
    !has(sort?.fieldId) ||
    !has(group) ||
    rules.some((rule) => !has(rule.fieldId, rule.kind))
  )
    return 'panoGridUnavailable'
  const leaves = rules.map(predicate).filter((leaf) => leaf !== undefined)
  if (leaves.length !== rules.length) return 'panoGridIncomplete'
  const [first] = leaves
  const filter =
    leaves.length <= 1
      ? first
      : match === 'all'
        ? { all: leaves }
        : { any: leaves }
  return {
    ...(text !== '' && { search: text }),
    ...(filter && { filter }),
    ...(group !== undefined && { groupColumnId: group }),
    ...(sort && {
      sortColumnId: sort.fieldId,
      sortDirection: sort.direction === 'ascending' ? 'asc' : 'desc',
    }),
    ...(skip && { skipViewDefaults: true }),
  }
}

export function arranged(
  column: string | undefined,
  direction?: 'asc' | 'desc',
): ViewSort | undefined {
  if (column === undefined) return
  return {
    fieldId: column,
    direction: direction === 'desc' ? 'descending' : 'ascending',
  }
}

export function toggleSort(id: string, current?: ViewSort): ViewSort {
  return {
    fieldId: id,
    direction:
      current?.fieldId === id && current.direction === 'ascending'
        ? 'descending'
        : 'ascending',
  }
}
