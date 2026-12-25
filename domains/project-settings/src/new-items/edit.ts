import type { Definition, Form, ItemType } from '../api'

// The form of its own that a type has for new items. Without one, a new item shows every
// field of the type.
export function createFormOf(
  { forms }: Definition,
  { createFormId }: ItemType,
): Form | undefined {
  return createFormId === undefined
    ? undefined
    : forms.find(({ id }) => id === createFormId)
}

// Fields and roles can have left the type since the person opened the form.
function fitting(form: Form, { fieldBindings, roleIds }: ItemType): Form {
  const { requiredRoleIds = [], ...rest } = form
  const roles = requiredRoleIds.filter((id) => roleIds.includes(id))
  return {
    ...rest,
    fields: form.fields.filter(({ fieldId }) =>
      fieldBindings.some((binding) => binding.fieldId === fieldId),
    ),
    ...(roles.length > 0 && { requiredRoleIds: roles }),
  }
}

// Gives the type this form for new items. `undefined`: a new item shows every field again.
export function putCreateForm(
  definition: Definition,
  typeId: string,
  form: Form | undefined,
): Definition {
  const type = definition.types.find(({ id }) => id === typeId)
  if (!type) return definition
  const { createFormId, ...rest } = type
  const next = form && fitting(form, type)
  const known = definition.forms.some(({ id }) => id === next?.id)
  return {
    ...definition,
    types: definition.types.map((one) =>
      one === type ? { ...rest, ...(next && { createFormId: next.id }) } : one,
    ),
    forms: !next
      ? definition.forms.filter(({ id }) => id !== createFormId)
      : known
        ? definition.forms.map((one) => (one.id === next.id ? next : one))
        : [...definition.forms, next],
  }
}
