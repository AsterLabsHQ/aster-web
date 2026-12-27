import type { Definition, ItemType, Relation } from '../api'

// What the server takes.
export const mostSprintRelations = 10

// The type whose items a relation puts into sprints of this type. An item belongs to one
// sprint at most, so the relation has to say so. `undefined`: it cannot do that.
export function plannedType(
  {
    sourceTypeId,
    targetTypeId,
    sourceMax,
    targetMax,
  }: Pick<
    Relation,
    'sourceTypeId' | 'targetTypeId' | 'sourceMax' | 'targetMax'
  >,
  typeId: string,
) {
  if (sourceTypeId === targetTypeId) return
  if (sourceTypeId === typeId) return targetMax === 1 ? targetTypeId : undefined
  if (targetTypeId === typeId) return sourceMax === 1 ? sourceTypeId : undefined
  return
}

export type SprintChoice = { readonly id: string; readonly name: string }

// The relations that can fill the sprints of a type. A type plans its items through one
// relation only, in this type and in all others.
export function sprintChoices(
  { types, relations }: Pick<Definition, 'types' | 'relations'>,
  typeId: string | undefined,
  chosen: readonly string[],
): readonly SprintChoice[] {
  if (typeId === undefined) return []
  const taken = new Set(
    types.flatMap(({ id, sprint }) =>
      relations
        .filter((one) =>
          id === typeId
            ? chosen.includes(one.id)
            : sprint?.itemRelationIds.includes(one.id) === true,
        )
        .map((one) => plannedType(one, id)),
    ),
  )
  return relations.flatMap((relation) => {
    const planned = plannedType(relation, typeId)
    const other = types.find(({ id }) => id === planned)
    if (!other) return []
    if (!chosen.includes(relation.id) && taken.has(planned)) return []
    return [{ id: relation.id, name: relation.name + ' · ' + other.name }]
  })
}

// Nodes have no status that starts or ends a sprint.
export function hasNodes(
  { workflows }: Pick<Definition, 'workflows'>,
  type: Pick<ItemType, 'workflowIds'>,
) {
  return workflows.some(
    ({ id, nodeFlow }) =>
      nodeFlow !== undefined && type.workflowIds.includes(id),
  )
}

// The sprint type that a relation fills. Without the relation its sprints would have no
// items, so it stays until the type says something else.
export function sprintOf(
  { types }: Pick<Definition, 'types'>,
  relationId: string,
) {
  return types.find(
    ({ sprint }) => sprint?.itemRelationIds.includes(relationId) === true,
  )
}
