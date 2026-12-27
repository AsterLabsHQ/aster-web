import type { Message } from '@aster/i18n/automation'
import { stepFormsOf } from '../step-forms/form'
import { enteredValue } from './field-values'
import type { Context, Step, Trigger } from './port'
import { movesOf, workflowsOf } from './selectors'

function needsNode({ eventType, deadline, dwell, collection }: Trigger) {
  return (
    eventType === 'work_item.node_activated' ||
    eventType === 'work_item.node_completed' ||
    deadline?.source.startsWith('node_') === true ||
    dwell?.source === 'node' ||
    collection?.filters?.some(
      (filter) =>
        filter.kind === 'active_node' ||
        filter.kind === 'workflow_node' ||
        (filter.kind === 'date_window' && filter.source.startsWith('node_')),
    ) === true
  )
}

function satisfiesForm(
  { definition, trigger, earlierValues }: Context,
  id: string,
) {
  const form = stepFormsOf(definition).find((one) => one.id === id)
  if (
    form === undefined ||
    form.typeId !== trigger.typeId ||
    (form.requiredRoleIds?.length ?? 0) > 0
  )
    return false
  // Even a conditional requirement has to be supplied before the transition.
  return form.fields.every(({ fieldId, required, requiredWhen }) => {
    if (required !== true && requiredWhen === undefined) return true
    const field = definition.fields.find((one) => one.id === fieldId)
    const value = earlierValues?.get(fieldId)
    return (
      !!field &&
      value != null &&
      enteredValue(field, value, true)?.value !== undefined
    )
  })
}

export function possibleMoves(
  context: Context,
  workflowId: string | undefined,
) {
  const { definition, trigger, previousMove } = context
  if (
    needsNode(trigger) ||
    (trigger.workflowId !== undefined && trigger.workflowId !== workflowId) ||
    (previousMove && previousMove.workflowId !== workflowId)
  )
    return []
  return movesOf(definition, trigger.typeId, workflowId).filter(
    ({ from, to, formId }) => {
      if (
        from === to ||
        (formId !== undefined && !satisfiesForm(context, formId))
      )
        return false
      if (previousMove) return previousMove.toStatusId === from
      if (trigger.statusId !== undefined && trigger.statusId !== from)
        return false
      return (trigger.collection?.filters ?? []).every(
        (filter) =>
          filter.kind !== 'status' ||
          (filter.workflowId === workflowId &&
            filter.statusIds.includes(from) === (filter.operator === 'in')),
      )
    },
  )
}

export function moveWorkflows(context: Context) {
  return workflowsOf(context.definition, context.trigger.typeId).filter(
    ({ id }) => possibleMoves(context, id).length > 0,
  )
}
export function moveUnavailable(context: Context): Message | undefined {
  if (needsNode(context.trigger)) return 'moveNoNode'
  if (
    context.trigger.typeId === undefined ||
    context.trigger.typeId === '' ||
    possibleMoves(context, undefined).length ||
    moveWorkflows(context).length
  )
    return undefined
  return 'moveUnavailable'
}

export function transitionIssue(
  { workflowId, fromStatusId, toStatusId }: Step,
  context: Context,
): Message | undefined {
  return (
    moveUnavailable(context) ??
    (possibleMoves(context, workflowId).some(
      ({ from, to }) => from === fromStatusId && to === toStatusId,
    )
      ? undefined
      : 'autoChooseMove')
  )
}
