import type { Definition, Form, FormContext, ItemType } from '../api'
import { fitFields } from '../bindings'
import { keyOf } from '../new-key'

// Where a type names a form of its own. Without one, all fields of the type show.
export type FormSlot = {
  // What the server calls the purpose of the form.
  readonly context: FormContext
  readonly formId: (type: ItemType) => string | undefined
  readonly withForm: (type: ItemType, formId: string | undefined) => ItemType
}

export const newItemSlot: FormSlot = {
  context: 'create',
  formId: ({ createFormId }) => createFormId,
  withForm: ({ createFormId: _before, ...type }, formId) => ({
    ...type,
    ...(formId !== undefined && { createFormId: formId }),
  }),
}
export const itemPageSlot: FormSlot = {
  context: 'detail',
  formId: ({ detailFormId }) => detailFormId,
  withForm: ({ detailFormId: _before, ...type }, formId) => ({
    ...type,
    ...(formId !== undefined && { detailFormId: formId }),
  }),
}

export function formIn(
  { forms }: Definition,
  type: ItemType,
  slot: FormSlot,
): Form | undefined {
  const formId = slot.formId(type)
  return formId === undefined
    ? undefined
    : forms.find(({ id }) => id === formId)
}

// The form that somebody changes, or a new one for the type.
export function startForm(
  before: Form | undefined,
  type: ItemType,
  { context }: FormSlot,
  newId: () => string,
): Form {
  if (before) return before
  const id = newId()
  const key = keyOf('form', id)
  return { id, key, name: type.name, typeId: type.id, context, fields: [] }
}

// Fields and roles can have left the type since the person opened the form.
export function fitting(form: Form, type: ItemType): Form {
  const { requiredRoleIds = [], ...rest } = fitFields(form, type)
  const roles = requiredRoleIds.filter((id) => type.roleIds.includes(id))
  return { ...rest, ...(roles.length > 0 && { requiredRoleIds: roles }) }
}

// Gives the type this form. `undefined`: all fields show again.
export function putForm(
  definition: Definition,
  typeId: string,
  slot: FormSlot,
  form: Form | undefined,
): Definition {
  const type = definition.types.find(({ id }) => id === typeId)
  if (!type) return definition
  const before = slot.formId(type)
  const next = form && fitting(form, type)
  const known = definition.forms.some(({ id }) => id === next?.id)
  return {
    ...definition,
    types: definition.types.map((one) =>
      one === type ? slot.withForm(type, next?.id) : one,
    ),
    forms: !next
      ? definition.forms.filter(({ id }) => id !== before)
      : known
        ? definition.forms.map((one) => (one.id === next.id ? next : one))
        : [...definition.forms, next],
  }
}
