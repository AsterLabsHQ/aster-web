import type { Definition, FlowNode, Move, Workflow } from '../api'
import { withForms } from '../bindings'
import { isOwned } from '../nodes/graph'

// Where a form can come up: a move from one status to another, or the end of a node.
export type Step = {
  readonly id: string
  readonly workflow: Workflow
  // The move, or the name of the node.
  readonly at: Move | FlowNode
  readonly formId: string | undefined
  // Nobody finishes it, or several nodes share what it asks for.
  readonly closed: boolean
}

export const isMove = (at: Step['at']): at is Move => 'from' in at

const stepId = ({ id }: Workflow, at: Step['at']) =>
  JSON.stringify(isMove(at) ? [id, at.from, at.to] : [id, at.id])

export function stepsOf(workflow: Workflow): readonly Step[] {
  const parts = workflow.nodeFlow?.nodes ?? workflow.transitions
  return parts.map((at) => ({
    id: stepId(workflow, at),
    workflow,
    at,
    formId: at.formId,
    closed: !isMove(at) && !isOwned(at),
  }))
}

export const stepsWith = ({ workflows }: Definition, formId: string) =>
  workflows
    .flatMap((workflow) => stepsOf(workflow))
    .filter((step) => step.formId === formId)

// The form belongs to one type, so nobody else may use the workflow. Each step has room for
// one form. A step that has this form already stays, so somebody can take it away.
export function freeSteps(
  { types, workflows }: Definition,
  typeId: string,
  formId: string | undefined,
): readonly Step[] {
  return workflows.flatMap((workflow) => {
    const users = types.filter(({ workflowIds }) =>
      workflowIds.includes(workflow.id),
    )
    const own = users.length === 1 && users.at(0)?.id === typeId
    return stepsOf(workflow).filter((step) =>
      step.formId === undefined ? own && !step.closed : step.formId === formId,
    )
  })
}

// Exactly these steps ask for the form. One that somebody else gave a form in the meantime
// keeps it.
export const giveSteps = (
  workflows: readonly Workflow[],
  formId: string,
  stepIds: ReadonlySet<string>,
) =>
  workflows.map((workflow) =>
    withForms(workflow, (at) =>
      at.formId === undefined || at.formId === formId
        ? stepIds.has(stepId(workflow, at))
          ? formId
          : undefined
        : at.formId,
    ),
  )
