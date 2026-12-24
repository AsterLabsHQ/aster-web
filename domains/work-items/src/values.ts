import { compareDates, type CalendarDate } from '@aster/ui'
import type { WorkItemField, WorkItemValue } from './types'

export function textValue(text: string): WorkItemValue | undefined {
  return text === '' ? undefined : { kind: 'text', text }
}

export function idsValue(ids: readonly string[]): WorkItemValue | undefined {
  return ids.length === 0 ? undefined : { kind: 'ids', ids }
}

export type FieldValues = ReadonlyMap<string, WorkItemValue | undefined>
type Values = { readonly values: FieldValues }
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

function sameDay(a: CalendarDate | undefined, b: CalendarDate | undefined) {
  return a && b ? compareDates(a, b) === 0 : a === b
}

function sameValue(a: WorkItemValue | undefined, b: WorkItemValue | undefined) {
  if (!a || !b) return a === b
  switch (a.kind) {
    case 'text':
      return b.kind === 'text' && a.text === b.text
    case 'ids':
      return (
        b.kind === 'ids' &&
        a.ids.length === b.ids.length &&
        a.ids.every((id) => b.ids.includes(id))
      )
    case 'flag':
      return b.kind === 'flag' && a.on === b.on
    case 'dates':
      return (
        b.kind === 'dates' && sameDay(a.start, b.start) && sameDay(a.end, b.end)
      )
  }
}

// Only a long text may begin with a space. Nothing but spaces is no text. An option that
// the field no longer has is no choice.
export function tidy(
  { type }: WorkItemField,
  value: WorkItemValue | undefined,
) {
  if (value?.kind === 'ids' && type.kind === 'options')
    return idsValue(
      value.ids.filter((id) => type.options.some((option) => option.id === id)),
    )
  if (value?.kind !== 'text') return value
  const text = value.text.trim()
  const long =
    type.kind === 'text' &&
    (type.format === 'paragraphs' || type.format === 'formatted')
  return textValue(text !== '' && long ? value.text : text)
}

// The edits with one more. A value that is back where it was is no edit, so it follows
// what the server says from then on.
export function withEdit(
  before: FieldValues,
  edits: FieldValues,
  id: string,
  value: WorkItemValue | undefined,
) {
  const next = new Map(edits)
  if (sameValue(value, before.get(id))) next.delete(id)
  else next.set(id, value)
  return next
}

// The values with the edits of a person over them.
export const editedValues = (before: FieldValues, edits: FieldValues) =>
  new Map([...before, ...edits])

// What a person really changed. The rest may have changed on the server meanwhile.
export function changedValues(
  fields: readonly WorkItemField[],
  before: FieldValues,
  edits: FieldValues,
) {
  return new Map(
    fields.flatMap((field) => {
      const { id } = field
      if (!edits.has(id)) return []
      const value = tidy(field, edits.get(id))
      return sameValue(value, before.get(id)) ? [] : [[id, value] as const]
    }),
  )
}
