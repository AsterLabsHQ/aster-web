import type { Definition, ItemType } from '../api'
import { fieldsOf } from '../bindings'
import { keyOf } from '../new-key'
import { kindOfType, type TypeKind } from './kinds'

// What a person enters about a type.
export type TypeValues = {
  readonly name: string
  readonly kind: TypeKind
  // People can make new items of it.
  readonly offered: boolean
  readonly fieldIds: readonly string[]
  // The one that new items use. Empty when the type has none of its own.
  readonly workflowId: string
  // Its items are sprints, filled through these relations.
  readonly sprint: boolean
  readonly sprintRelationIds: readonly string[]
}

// The picker shows the fields in the order of its choices.
export function fieldChoices(
  definition: Definition,
  type: ItemType | undefined,
) {
  if (!type) return definition.fields
  const chosen = fieldsOf(definition, type)
  return [
    ...chosen,
    ...definition.fields.filter((field) => !chosen.includes(field)),
  ]
}

export function valuesOf(
  definition: Definition,
  type: ItemType | undefined,
): TypeValues {
  return type
    ? {
        name: type.name,
        kind: kindOfType(type),
        offered: type.disabled !== true,
        fieldIds: fieldsOf(definition, type).map(({ id }) => id),
        workflowId: type.defaultWorkflowId ?? '',
        sprint: type.sprint !== undefined,
        sprintRelationIds: type.sprint?.itemRelationIds ?? [],
      }
    : {
        name: '',
        kind: 'item',
        offered: true,
        fieldIds: [],
        workflowId: '',
        sprint: false,
        sprintRelationIds: [],
      }
}

// The type as it goes into the configuration. What this form does not know stays.
export function typeOf(
  {
    name,
    kind,
    offered,
    workflowId,
    sprint: isSprint,
    sprintRelationIds,
  }: TypeValues,
  before: ItemType | undefined,
  newId: () => string,
): ItemType {
  const id = before?.id ?? newId()
  const {
    isTask: _isTask,
    overallSchedule,
    disabled: _disabled,
    sprint,
    defaultWorkflowId: _workflow,
    ...rest
  } = before ?? {
    id,
    key: keyOf('type', id),
    fieldBindings: [],
    roleIds: [],
    workflowIds: [],
  }
  // The server leaves out what does not hold. So does this, and nothing looks changed.
  return {
    ...rest,
    name: name.trim(),
    ...(kind === 'task' && { isTask: true }),
    ...(kind === 'item' && overallSchedule && { overallSchedule }),
    ...(!offered && { disabled: true }),
    ...(kind === 'item' &&
      isSprint && {
        sprint: { ...sprint, itemRelationIds: sprintRelationIds },
      }),
    ...(workflowId !== '' && { defaultWorkflowId: workflowId }),
  }
}
