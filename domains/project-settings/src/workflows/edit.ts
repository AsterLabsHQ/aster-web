import type { Definition, ItemType, Workflow } from '../api'

export function typesWith({ types }: Definition, workflowId: string) {
  return types.filter(({ workflowIds }) => workflowIds.includes(workflowId))
}

// A type with workflows always has one of them for new items.
function bind(type: ItemType, workflowId: string, used: boolean): ItemType {
  if (type.workflowIds.includes(workflowId) === used) return type
  const { defaultWorkflowId, ...rest } = type
  const workflowIds = used
    ? [...type.workflowIds, workflowId]
    : type.workflowIds.filter((id) => id !== workflowId)
  const first =
    defaultWorkflowId !== undefined && workflowIds.includes(defaultWorkflowId)
      ? defaultWorkflowId
      : workflowIds.at(0)
  return {
    ...rest,
    workflowIds,
    ...(first !== undefined && { defaultWorkflowId: first }),
  }
}

const giveTo = (
  types: readonly ItemType[],
  workflowId: string,
  typeIds: ReadonlySet<string>,
) => types.map((type) => bind(type, workflowId, typeIds.has(type.id)))

// Its nodes may have changed since the person opened the form, which only names it.
const renewed = (before: Workflow, next: Workflow) =>
  before.nodeFlow ? { ...before, name: next.name } : next

// Adds the workflow or takes the place of the one with its id, for exactly these types.
export function putWorkflow(
  definition: Definition,
  workflow: Workflow,
  typeIds: ReadonlySet<string>,
): Definition {
  const { workflows, types } = definition
  return {
    ...definition,
    workflows: workflows.some(({ id }) => id === workflow.id)
      ? workflows.map((one) =>
          one.id === workflow.id ? renewed(one, workflow) : one,
        )
      : [...workflows, workflow],
    types: giveTo(types, workflow.id, typeIds),
  }
}

// A type that has no other goes on with the workflow that every project has.
export function dropWorkflow(
  definition: Definition,
  workflowId: string,
): Definition {
  return {
    ...definition,
    workflows: definition.workflows.filter(({ id }) => id !== workflowId),
    types: giveTo(definition.types, workflowId, new Set()),
  }
}
