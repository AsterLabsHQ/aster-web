import type { Definition, Field } from '../api'
import { giveTo } from '../bindings'

// Adds the field or takes the place of the one with its id, and gives it to these types.
export function putField(
  definition: Definition,
  field: Field,
  typeIds: readonly string[],
): Definition {
  const known = definition.fields.some(({ id }) => id === field.id)
  return giveTo(
    {
      ...definition,
      fields: known
        ? definition.fields.map((one) => (one.id === field.id ? field : one))
        : [...definition.fields, field],
    },
    field.id,
    new Set(typeIds),
  )
}

export function dropField(definition: Definition, fieldId: string): Definition {
  const rest = giveTo(definition, fieldId, new Set())
  return { ...rest, fields: rest.fields.filter(({ id }) => id !== fieldId) }
}
