import type { Status } from '../api'
import type { AutomationDefinition, Context, Trigger } from './port'
import { fieldsOf, statusesOf, workflowsOf } from './selectors'

type Source = Pick<Context, 'definition' | 'trigger'>

export function dateFields({ definition, trigger }: Source) {
  return fieldsOf(definition, trigger.typeId).filter(
    ({ kind }) => kind === 'date',
  )
}

export function nodeWorkflows({ definition, trigger }: Source) {
  return workflowsOf(definition, trigger.typeId).filter(
    ({ nodeFlow }) => nodeFlow,
  )
}

export function nodesIn(source: Source, workflowId: string | undefined) {
  return (
    nodeWorkflows(source).find(({ id }) => id === workflowId)?.nodeFlow
      ?.nodes ?? []
  )
}

export function selectedNodes({ nodeId, nodeIds }: Trigger) {
  return nodeId === undefined ? (nodeIds ?? []) : [nodeId]
}

export function statusWorkflows({ definition, trigger }: Source) {
  return workflowsOf(definition, trigger.typeId).filter(
    ({ nodeFlow }) => !nodeFlow,
  )
}

// A status dwell can span status-only workflows. A status filter always
// selects one workflow unless the type uses the project's default.
export function dwellStatuses(
  definition: AutomationDefinition,
  trigger: Trigger,
) {
  const workflows = workflowsOf(definition, trigger.typeId)
  const statuses =
    workflows.length === 0 && trigger.workflowId === undefined
      ? statusesOf(definition, trigger.typeId)
      : statusWorkflows({ definition, trigger }).flatMap((flow) =>
          trigger.workflowId === undefined || flow.id === trigger.workflowId
            ? flow.statuses
            : [],
        )
  const choices = new Map<string, Status>()
  for (const status of statuses)
    if (status.category !== 'done') choices.set(status.id, status)
  return Array.from(choices.values())
}

export function filterStatuses(
  { definition, trigger }: Source,
  workflowId: string | undefined,
) {
  const workflows = workflowsOf(definition, trigger.typeId)
  if (workflows.length === 0 && workflowId === undefined)
    return statusesOf(definition, trigger.typeId)
  return workflows.find(({ id }) => id === workflowId)?.statuses ?? []
}
