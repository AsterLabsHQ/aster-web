import type { Definition, Form, ItemType } from '../api'
import {
  askable,
  askedOf,
  fieldOf,
  firstAsked,
  type Asked,
} from '../forms/asked'
import { formIn, newItemSlot, startForm } from '../forms/edit'

// What a person enters about the form for a new item.
export type NewItemValues = {
  // The type has a form of its own. Otherwise a new item shows every field.
  readonly own: boolean
  readonly asked: readonly Asked[]
  readonly roleIds: readonly string[]
}

export function valuesOf(
  definition: Definition,
  type: ItemType,
): NewItemValues {
  const form = formIn(definition, type, newItemSlot)
  return {
    own: form !== undefined,
    // Whoever starts a form of its own starts with what a new item shows now.
    asked: form
      ? form.fields.map((one) => askedOf(one, type))
      : askable(definition, type).map(({ id }) => firstAsked(type, id)),
    roleIds: form?.requiredRoleIds ?? [],
  }
}

// The form as it goes into the configuration. What this dialog does not know stays.
export function formOf(
  { own, asked, roleIds }: NewItemValues,
  definition: Definition,
  type: ItemType,
  newId: () => string,
): Form | undefined {
  if (!own) return undefined
  const before = formIn(definition, type, newItemSlot)
  const { requiredRoleIds: _roles, ...rest } = startForm(
    before,
    type,
    newItemSlot,
    newId,
  )
  return {
    ...rest,
    fields: asked.map((one) => fieldOf(one, before, type)),
    ...(roleIds.length > 0 && { requiredRoleIds: roleIds }),
  }
}
