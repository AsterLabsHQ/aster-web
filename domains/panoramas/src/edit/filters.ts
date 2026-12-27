import type { SourceField, SourceFilter, SourceType } from '../data/api'
import { decimal, label, operators as comparisonsFor } from '../comparisons'

const presence = ['is_empty', 'is_set'] as const
const multiple = ['contains', ...presence] as const
type Operator = ReturnType<typeof comparisonsFor>[number]
export type Condition = {
  readonly fieldId: string
  readonly op: Operator
  readonly input: string
}

export type Criteria = {
  readonly match: 'all' | 'any'
  readonly rows: readonly Condition[]
}

export function filterFields(type: SourceType) {
  const allowed = new Set(type.publicFilterFieldIds)
  return type.fields.filter((field) => allowed.has(field.id))
}

export function operators({ kind }: SourceField): readonly Operator[] {
  switch (kind) {
    case 'text':
    case 'rich_text':
    case 'url':
      return comparisonsFor('text')
    case 'number':
    case 'percentage':
    case 'date':
    case 'boolean':
    case 'select':
      return comparisonsFor(kind)
    case 'multi_select':
    case 'tags':
      return multiple
    default:
      return presence
  }
}

export function comparisons(field: SourceField) {
  return operators(field).map((value) => ({ value, text: label(value) }))
}

export function takesValue(op: Operator) {
  return op !== 'is_empty' && op !== 'is_set'
}

function valueOf(field: SourceField, input: string) {
  if (input === '') return undefined
  switch (field.kind) {
    case 'boolean':
      return input === 'true' ? true : input === 'false' ? false : undefined
    case 'select':
    case 'multi_select':
      return field.options?.find(({ id }) => id === input)?.id
    case 'number':
    case 'percentage':
      return decimal(input)
    default:
      return input
  }
}

export function conditionOf(
  fields: readonly SourceField[],
  { fieldId, op: operator, input }: Condition,
): SourceFilter | undefined {
  const field = fields.find(({ id }) => id === fieldId)
  if (!field || !operators(field).includes(operator)) return undefined
  if (!takesValue(operator)) return { fieldId, operator }
  const value = valueOf(field, input)
  return value === undefined ? undefined : { fieldId, operator, value }
}

// Saved trees outside the editor's vocabulary are kept intact as one removable filter.
export function criteriaOf(
  type: SourceType,
  filter: SourceFilter | undefined,
): Criteria | undefined {
  if (!filter) return { match: 'all', rows: [] }
  const fields = filterFields(type)
  const rows: Condition[] = []
  for (const entry of filter.all ?? filter.any ?? [filter]) {
    if (
      Object.keys(entry).some(
        (key) => !['fieldId', 'operator', 'value'].includes(key),
      )
    )
      return undefined
    const field = fields.find(({ id }) => id === entry.fieldId)
    if (!field) return undefined
    const op = operators(field).find((one) => one === entry.operator)
    const raw = entry.value
    if (!op || typeof raw === 'object') return undefined
    const input = raw === undefined ? '' : String(raw)
    const row = { fieldId: field.id, op, input }
    const read = conditionOf(fields, row)
    if (!read || read.value !== raw) return undefined
    rows.push(row)
  }
  return { match: filter.any ? 'any' : 'all', rows }
}

export function writeFilter(
  type: SourceType | undefined,
  criteria: Criteria,
): SourceFilter | undefined {
  if (!type || criteria.rows.length > 63) return undefined
  const fields = filterFields(type)
  const rows: SourceFilter[] = []
  for (const condition of criteria.rows) {
    const row = conditionOf(fields, condition)
    if (!row) return undefined
    rows.push(row)
  }
  if (rows.length <= 1) return rows.at(0)
  return criteria.match === 'all' ? { all: rows } : { any: rows }
}
