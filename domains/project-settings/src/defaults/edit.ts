import type { Definition, Edit, Field, FieldBinding, ItemType } from '../api'
import { fieldsOf } from '../bindings'
import { same } from '../changes'
import { editOf } from '../edit-of'
import { editorOf } from './editors'
import type { DefaultInput } from './values'

// No entry means "take the latest". An entry without a value means "clear".
export type Changes = readonly {
  readonly field: Pick<Field, 'id' | 'kind'>
  readonly before: unknown
  readonly input: DefaultInput | undefined
}[]

// Reordering fields and changing permissions do not change the defaults.
export function defaultsOf({ fieldBindings }: ItemType) {
  return fieldBindings
    .flatMap(({ fieldId, defaultValue }) =>
      defaultValue === undefined ? [] : [{ fieldId, defaultValue }],
    )
    .toSorted((a, b) => a.fieldId.localeCompare(b.fieldId))
}

function withValue(binding: FieldBinding, value: unknown): FieldBinding {
  const { defaultValue: _previous, ...rest } = binding
  return value === undefined ? rest : { ...rest, defaultValue: value }
}

// The form and the queued save both check the defaults against the current fields.
export function linesOf(
  definition: Definition,
  type: ItemType,
  changes: Changes,
) {
  const bindings = new Map(type.fieldBindings.map((one) => [one.fieldId, one]))
  return fieldsOf(definition, type).flatMap((field) => {
    const binding = bindings.get(field.id)
    const editor = editorOf(field.kind)
    if (!binding || !editor) return []
    const stored = binding.defaultValue
    const change = changes.find((one) => one.field.id === field.id)
    if (editor.clearOnly === true && stored === undefined && !change) return []
    const input = change ? change.input : editor.read(stored)
    const present = change ? input !== undefined : stored !== undefined
    const before = change ? change.before : stored
    const value =
      input !== undefined && editor.write ? editor.write(input) : input
    const problem = !present
      ? undefined
      : input === undefined ||
          (change &&
            (editor.clearOnly === true ||
              change.field.kind !== field.kind ||
              editor.read(value) === undefined))
        ? ('defaultBroken' as const)
        : editor.problem(input, field, binding.required === true)
    return [
      {
        field,
        editor,
        input,
        before,
        present,
        problem,
        edited: change !== undefined,
        next:
          change && problem === undefined && !same(value, before)
            ? withValue(binding, value)
            : binding,
      },
    ]
  })
}

export function changeDefault(
  changes: Changes,
  { field, editor, before }: ReturnType<typeof linesOf>[number],
  input: DefaultInput | undefined,
): Changes {
  const rest = changes.filter((one) => one.field.id !== field.id)
  // Clearing a value we could not read is a change too.
  if (
    input === undefined
      ? before === undefined
      : same(input, editor.read(before))
  )
    return rest
  return [...rest, { field, before, input }]
}

export function editDefaults(type: ItemType, changes: Changes): Edit {
  return editOf(
    type,
    (now: Definition) => now.types,
    (now, current) => {
      if (!current) return undefined
      const lines = linesOf(now, current, changes)
      if (lines.some(({ problem }) => problem !== undefined)) return undefined
      const next = new Map(lines.map((line) => [line.field.id, line.next]))
      const fieldBindings = current.fieldBindings.map(
        (one) => next.get(one.fieldId) ?? one,
      )
      return {
        ...now,
        types: now.types.map((one) =>
          one === current ? { ...current, fieldBindings } : one,
        ),
      }
    },
  )
}
