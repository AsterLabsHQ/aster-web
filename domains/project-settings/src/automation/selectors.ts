import type { Definition, FlowNode, Move, Status } from '../api'
import { askable } from '../forms/asked'
import type { AutomationDefinition, Context, Trigger } from './port'

type TypeId = string | undefined

export function validMembers(
  context: Context,
  ids: readonly string[] = [],
  assignees = false,
) {
  return (
    ids.length > 0 &&
    ids.length <= (assignees ? 10 : 50) &&
    new Set(ids).size === ids.length &&
    ids.every((id) =>
      context.members.some(
        (member) =>
          member.id === id &&
          !member.disabled &&
          (!assignees || member.kind === 'human'),
      ),
    )
  )
}

export const typesOf = ({ types }: Definition) =>
  types.filter(
    ({ visibility, readGroupIds }) =>
      visibility !== 'participants' && (readGroupIds?.length ?? 0) === 0,
  )

function typeOf(definition: Definition, typeId: TypeId) {
  return typesOf(definition).find(({ id }) => id === typeId)
}

export function fieldsOf(definition: Definition, typeId: TypeId) {
  const type = typeOf(definition, typeId)
  if (!type) return []
  const privateFields = new Set(
    type.fieldBindings.flatMap(({ fieldId, readRoleIds, readGroupIds }) =>
      (readRoleIds?.length ?? 0) + (readGroupIds?.length ?? 0) > 0
        ? [fieldId]
        : [],
    ),
  )
  return askable(definition, type).filter(({ id }) => !privateFields.has(id))
}

export function rolesOf(definition: Definition, typeId: TypeId) {
  const type = typeOf(definition, typeId)
  return definition.roles.filter(({ id }) => type?.roleIds.includes(id))
}

export function workflowsOf(definition: Definition, typeId: TypeId) {
  const type = typeOf(definition, typeId)
  return definition.workflows.filter(({ id }) => type?.workflowIds.includes(id))
}

function defaultOf(definition: AutomationDefinition, typeId: TypeId) {
  if (typeOf(definition, typeId)?.workflowIds.length !== 0) return undefined
  return definition.defaults?.find(({ id }) => id === typeId)?.workflow
}

function distinct<T extends { readonly id: string }>(parts: readonly T[]) {
  return Array.from(new Map(parts.map((part) => [part.id, part])).values())
}

export function statusesOf(
  definition: AutomationDefinition,
  typeId: TypeId,
): readonly Status[] {
  return (
    defaultOf(definition, typeId)?.statuses ??
    distinct(
      workflowsOf(definition, typeId).flatMap(({ statuses }) => statuses),
    )
  )
}

export function nodesOf(
  definition: Definition,
  trigger: Trigger,
): readonly FlowNode[] {
  return distinct(
    workflowsOf(definition, trigger.typeId).flatMap(({ id, nodeFlow }) =>
      trigger.workflowId === undefined || id === trigger.workflowId
        ? (nodeFlow?.nodes ?? [])
        : [],
    ),
  )
}

export function movesOf(
  definition: AutomationDefinition,
  typeId: TypeId,
  workflowId: string | undefined,
): readonly Move[] {
  if (workflowId === undefined)
    return defaultOf(definition, typeId)?.transitions ?? []
  const workflow = workflowsOf(definition, typeId).find(
    ({ id }) => id === workflowId,
  )
  if (!workflow || workflow.nodeFlow) return []
  // A preceding step can supply required values. The server checks them in order.
  return workflow.transitions.filter(
    ({ roleIds, formId }) =>
      (roleIds?.length ?? 0) === 0 &&
      (definition.forms.find(({ id }) => id === formId)?.requiredRoleIds
        ?.length ?? 0) === 0,
  )
}
