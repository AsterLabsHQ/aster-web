import { compareDates, type CalendarDate } from '@aster/ui'
import type { FileChange, WorkItemField, WorkItemValue } from './types'

// What the server keeps of a formatted text.
export const maxTextBytes = 32_768

export function textValue(text: string): WorkItemValue | undefined {
  return text === '' ? undefined : { kind: 'text', text }
}

export function idsValue(ids: readonly string[]): WorkItemValue | undefined {
  return ids.length === 0 ? undefined : { kind: 'ids', ids }
}

export function filesValue(ids: readonly string[]): WorkItemValue | undefined {
  return ids.length === 0 ? undefined : { kind: 'files', ids }
}

export type FieldValues = ReadonlyMap<string, WorkItemValue | undefined>
type Values = { readonly values: FieldValues }
type Dates = Omit<Extract<WorkItemValue, { kind: 'dates' }>, 'kind'>

export function datesValue({ start, end }: Dates): WorkItemValue | undefined {
  return start || end ? { kind: 'dates', start, end } : undefined
}

type Value = WorkItemValue | undefined
export const textIn = (value: Value) =>
  value?.kind === 'text' ? value.text : ''
export const idsIn = (value: Value): readonly string[] =>
  value?.kind === 'ids' || value?.kind === 'files' ? value.ids : []
export function withFile(value: Value, { change, id }: FileChange) {
  const others = idsIn(value).filter((one) => one !== id)
  return filesValue(change === 'add' ? [...others, id] : others)
}
export const datesIn = (value: Value): Dates =>
  value?.kind === 'dates' ? { start: value.start, end: value.end } : {}

function valueOf({ values }: Values, field: string | undefined) {
  return field === undefined ? undefined : values.get(field)
}

export function textOf(item: Values, field: string | undefined) {
  return textIn(valueOf(item, field))
}

export function idsOf(item: Values, field: string | undefined) {
  return idsIn(valueOf(item, field))
}

export function datesOf(item: Values, field: string | undefined) {
  return datesIn(valueOf(item, field))
}

function sameDay(a: CalendarDate | undefined, b: CalendarDate | undefined) {
  return a && b ? compareDates(a, b) === 0 : a === b
}

export function sameValue(
  a: WorkItemValue | undefined,
  b: WorkItemValue | undefined,
) {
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
    case 'files':
      return (
        b.kind === 'files' &&
        a.unsent === b.unsent &&
        a.ids.join(' ') === b.ids.join(' ') &&
        a.added?.join(' ') === b.added?.join(' ')
      )
    case 'flag':
      return b.kind === 'flag' && a.on === b.on
    case 'dates':
      return (
        b.kind === 'dates' && sameDay(a.start, b.start) && sameDay(a.end, b.end)
      )
  }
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
// One field can hide or close another one. What a person wrote there does not count, which
// can bring a third one back. Rules never go round in circles, so each round settles one
// more field at least.
export function settleEdits(
  before: FieldValues,
  edits: FieldValues,
  fieldsFor: (values: FieldValues) => readonly WorkItemField[],
) {
  let values: FieldValues = editedValues(before, edits)
  let fields = fieldsFor(values)
  for (let round = 0; round < edits.size; round += 1) {
    const open = new Set(
      fields.filter(({ readOnly }) => readOnly !== true).map(({ id }) => id),
    )
    values = editedValues(
      before,
      new Map([...edits].filter(([id]) => open.has(id))),
    )
    fields = fieldsFor(values)
  }
  return { values, fields }
}

export const editedValues = (before: FieldValues, edits: FieldValues) =>
  new Map([...before, ...edits])
