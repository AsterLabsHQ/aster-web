import type { WorkItemValue } from './types'

export function textValue(text: string): WorkItemValue | undefined {
  return text === '' ? undefined : { kind: 'text', text }
}

export function idsValue(ids: readonly string[]): WorkItemValue | undefined {
  return ids.length === 0 ? undefined : { kind: 'ids', ids }
}

type Values = {
  readonly values: ReadonlyMap<string, WorkItemValue | undefined>
}
type Dates = Omit<Extract<WorkItemValue, { kind: 'dates' }>, 'kind'>

export function datesValue({ start, end }: Dates): WorkItemValue | undefined {
  return start || end ? { kind: 'dates', start, end } : undefined
}

function valueOf({ values }: Values, field: string | undefined) {
  return field === undefined ? undefined : values.get(field)
}

export function textOf(item: Values, field: string | undefined) {
  const value = valueOf(item, field)
  return value?.kind === 'text' ? value.text : ''
}

export function idsOf(
  item: Values,
  field: string | undefined,
): readonly string[] {
  const value = valueOf(item, field)
  return value?.kind === 'ids' ? value.ids : []
}

export function datesOf(item: Values, field: string | undefined): Dates {
  const value = valueOf(item, field)
  return value?.kind === 'dates' ? { start: value.start, end: value.end } : {}
}

export function flagOf(item: Values, field: string) {
  const value = valueOf(item, field)
  return value?.kind === 'flag' ? value.on : undefined
}
