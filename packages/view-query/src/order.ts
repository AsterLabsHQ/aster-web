import type { ViewField, ViewQuery, ViewSort } from './model'

export type Mode = 'sort' | 'group'
export type OrderRow = {
  readonly id: string
  readonly fieldId?: string
  readonly direction: ViewSort['direction']
}

export function orderRows(query: ViewQuery, mode: Mode): OrderRow[] {
  const rows =
    mode === 'sort'
      ? query.sort
      : query.group.map((fieldId) => ({
          fieldId,
          direction: 'ascending' as const,
        }))
  return rows.map(({ fieldId, direction }, index) => ({
    id: String(index),
    fieldId,
    direction,
  }))
}

export function applyOrder(
  query: ViewQuery,
  mode: Mode,
  rows: readonly OrderRow[],
): ViewQuery {
  const sort = rows.flatMap(({ fieldId, direction }) =>
    fieldId === undefined ? [] : [{ fieldId, direction }],
  )
  return mode === 'sort'
    ? { ...query, sort }
    : { ...query, group: sort.map((row) => row.fieldId) }
}

export function orderChoices(
  fields: readonly ViewField[],
  mode: Mode,
  rows: readonly OrderRow[],
  current?: OrderRow,
) {
  return fields.filter(
    (field) =>
      (mode === 'sort' ? field.sortable : field.groupable) &&
      !rows.some((row) => row.id !== current?.id && row.fieldId === field.id),
  )
}
