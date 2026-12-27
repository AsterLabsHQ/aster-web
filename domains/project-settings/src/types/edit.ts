import type { Definition, ItemType } from '../api'
import { giveTo, usersOf, withoutForms } from '../bindings'

// Adds the type or takes the place of the one with its id, and gives it these fields.
// Which fields the other types use stays.
export function putType(
  definition: Definition,
  { fieldBindings: _bindings, defaultWorkflowId, ...type }: ItemType,
  fieldIds: readonly string[],
): Definition {
  const before = definition.types.find(({ id }) => id === type.id)
  // The type may have got other fields, roles and workflows since the person opened the form.
  const { workflowIds, roleIds, fieldBindings } = before ?? {
    ...type,
    fieldBindings: [],
  }
  const first = [defaultWorkflowId, before?.defaultWorkflowId].find(
    (id) => id !== undefined && workflowIds.includes(id),
  )
  const next: ItemType = {
    ...type,
    workflowIds,
    roleIds,
    fieldBindings,
    ...(first !== undefined && { defaultWorkflowId: first }),
  }
  const typed: Definition = {
    ...definition,
    types: before
      ? definition.types.map((one) => (one === before ? next : one))
      : [...definition.types, next],
  }
  return definition.fields.reduce((now, { id }) => {
    const users = new Set(usersOf(now, id).map((one) => one.id))
    if (users.has(type.id) === fieldIds.includes(id)) return now
    if (fieldIds.includes(id)) users.add(type.id)
    else users.delete(type.id)
    return giveTo(now, id, users)
  }, typed)
}

// Its forms go too, also where a step asks for one. So do its relations, which would
// otherwise lead nowhere. Its fields stay for other types.
export function dropType(definition: Definition, typeId: string): Definition {
  const forms = definition.forms.filter((form) => form.typeId === typeId)
  const relations = definition.relations.filter(
    ({ sourceTypeId, targetTypeId }) =>
      sourceTypeId !== typeId && targetTypeId !== typeId,
  )
  // Sprints keep the relations that are left. Without any, nothing fills them, so the
  // type is an ordinary one again.
  function withoutGone({ sprint, ...type }: ItemType): ItemType {
    const itemRelationIds = sprint?.itemRelationIds.filter((id) =>
      relations.some((one) => one.id === id),
    )
    return itemRelationIds !== undefined && itemRelationIds.length > 0
      ? { ...type, sprint: { ...sprint, itemRelationIds } }
      : type
  }
  return {
    ...definition,
    workflows: withoutForms(
      definition.workflows,
      new Set(forms.map(({ id }) => id)),
    ),
    types: definition.types
      .filter(({ id }) => id !== typeId)
      .map((type) => (type.sprint ? withoutGone(type) : type)),
    forms: definition.forms.filter((form) => !forms.includes(form)),
    relations,
  }
}
