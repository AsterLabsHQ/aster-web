import type { Definition, FlowNode, Move, Workflow } from '../api'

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
    closed:
      !isMove(at) &&
      (at.completion === 'automatic' || at.resourceId !== undefined),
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

type Rewrite = (
  stepId: string,
  formId: string | undefined,
) => string | undefined

function withForms(workflow: Workflow, rewrite: Rewrite): Workflow {
  function change<At extends Step['at']>(at: At): At {
    const { formId, ...rest } = at
    const next = rewrite(stepId(workflow, at), formId)
    if (next === formId) return at
    return { ...rest, ...(next !== undefined && { formId: next }) } as At
  }
  const { nodeFlow } = workflow
  return {
    ...workflow,
    transitions: workflow.transitions.map(change),
    ...(nodeFlow && {
      nodeFlow: { ...nodeFlow, nodes: nodeFlow.nodes.map(change) },
    }),
  }
}

// Exactly these steps ask for the form. One that somebody else gave a form in the meantime
// keeps it.
export const giveSteps = (
  workflows: readonly Workflow[],
  formId: string,
  stepIds: ReadonlySet<string>,
) =>
  workflows.map((workflow) =>
    withForms(workflow, (id, before) =>
      before === undefined || before === formId
        ? stepIds.has(id)
          ? formId
          : undefined
        : before,
    ),
  )

// No step asks for these forms any more.
export const withoutForms = (
  workflows: readonly Workflow[],
  formIds: ReadonlySet<string>,
) =>
  workflows.map((workflow) =>
    withForms(workflow, (_id, before) =>
      before !== undefined && formIds.has(before) ? undefined : before,
    ),
  )
