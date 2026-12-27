import type { Field } from '../api'
import { same } from '../changes'
import { editorOf } from '../defaults/editors'
import type { Context, Step } from './port'
import { fieldsOf } from './selectors'

// The same editor reads saved values and unfinished input. Only decimals have a
// different representation while a person is typing.
export function enteredValue(field: Field, raw: unknown, required: boolean) {
  const editor = editorOf(field.kind)
  if (!editor || editor.clearOnly === true) return undefined
  const input = editor.write && typeof raw === 'string' ? raw : editor.read(raw)
  const problem =
    input === undefined ? undefined : editor.problem(input, field, required)
  const value =
    input === undefined || problem !== undefined
      ? undefined
      : editor.write
        ? editor.write(input)
        : input
  return { Editor: editor.Editor, input, problem, value }
}

export function writableFields(
  { definition }: Context,
  typeId: string | undefined,
) {
  const type = definition.types.find(({ id }) => id === typeId)
  if (!type) return []
  const bindings = new Map(type.fieldBindings.map((one) => [one.fieldId, one]))
  return fieldsOf(definition, typeId).flatMap((field) => {
    const binding = bindings.get(field.id)
    const editor = editorOf(field.kind)
    if (
      !binding ||
      !editor ||
      editor.clearOnly === true ||
      (binding.writeRoleIds?.length ?? 0) > 0 ||
      (binding.writeGroupIds?.length ?? 0) > 0
    )
      return []
    return [{ field, required: binding.required === true }]
  })
}

// An absent key leaves the value alone. Only null explicitly clears it.
export function writeValues(
  context: Context,
  typeId: string | undefined,
  values: Step['values'],
): Step['values'] {
  const entries = Object.entries(values ?? {})
  if (entries.length > 80) return undefined
  const available = new Map(
    writableFields(context, typeId).map((entry) => [entry.field.id, entry]),
  )
  const result = new Map<string, unknown>()
  for (const [id, raw] of entries) {
    const entry = available.get(id)
    if (!entry) return undefined
    const value =
      raw === null && !entry.required
        ? null
        : enteredValue(entry.field, raw, entry.required)?.value
    if (value === undefined) return undefined
    result.set(id, value)
  }
  return Object.fromEntries(result)
}

export function canEditValues(
  context: Context,
  typeId: string | undefined,
  values: Step['values'],
) {
  return (
    values === undefined || same(writeValues(context, typeId, values), values)
  )
}
