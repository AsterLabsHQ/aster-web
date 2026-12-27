import * as z from 'zod/mini'
import { action, actions } from './automation-actions'
import { conditions, trigger } from './automation-triggers'
import {
  id,
  moment,
  positiveRevision,
  type Body,
  type Schemas,
} from './operations'

const match = z.enum(['all', 'any'])
const name = z
  .string()
  .check(z.refine((text) => text.length > 0 && Array.from(text).length <= 120))

type Trigger = z.output<typeof trigger>
type Step = z.output<typeof action>
type Plan = {
  trigger: Trigger
  actions: Step[]
  conditionMatch?: 'all' | 'any'
  conditions?: z.output<typeof conditions>
}

function hasTriggerNode({
  eventType,
  workflowId,
  nodeId,
  nodeIds,
  deadline,
  dwell,
}: Trigger) {
  if (workflowId === undefined) return false
  if (eventType === 'work_item.node_activated') return true
  if (eventType === 'work_item.node_completed') return nodeId !== undefined
  return (
    (nodeId !== undefined || nodeIds !== undefined) &&
    (deadline?.source.startsWith('node_') === true || dwell?.source === 'node')
  )
}

function validPlan({ trigger, actions, conditions, conditionMatch }: Plan) {
  const count = conditions?.length ?? 0
  if (trigger.collection) {
    const total = count + (trigger.collection.filters?.length ?? 0)
    if (total < 1 || total > 20) return false
  }
  if (trigger.schedule)
    return (
      count === 0 &&
      conditionMatch !== 'any' &&
      actions.length === 1 &&
      actions[0]?.kind === 'send_metric_digest'
    )
  if (actions.some(({ kind }) => kind === 'send_metric_digest')) return false
  const { eventType } = trigger
  return actions.every(
    ({ recipients }) =>
      recipients === undefined ||
      recipients.every(({ kind, addedOnly }) => {
        if (addedOnly === true && eventType !== 'work_item.assignees_changed')
          return false
        if (kind === 'trigger_node_assignees') return hasTriggerNode(trigger)
        if (kind === 'trigger_actor')
          return (
            eventType !== 'work_item.created' &&
            !trigger.collection &&
            !trigger.deadline &&
            !trigger.dwell
          )
        return true
      }),
  )
}

const base = {
  name,
  trigger,
  conditions: z.exactOptional(conditions),
  conditionMatch: z.exactOptional(match),
}
const settings = {
  ...base,
  installationId: id,
  enabled: z.boolean(),
  actions,
}

type PlanFields = Exclude<keyof Plan, 'conditionMatch'> | 'action'
type Rule = Omit<Schemas['AutomationRule'], PlanFields> &
  Required<Plan> & {
    action?: Step
  }
type Input = Omit<Body<'putAutomationRule'>, PlanFields> & Plan
export const ruleInput: z.ZodMiniType<Input> = z
  .strictObject({
    ...settings,
    expectedRevision: z.int().check(z.nonnegative()),
  })
  .check(z.refine(validPlan))

export const rule: z.ZodMiniType<Rule> = z
  .object({
    ...settings,
    id,
    projectId: id,
    revision: positiveRevision,
    name: z.string(),
    updatedAt: moment,
    conditions,
    conditionMatch: match,
    action: z.exactOptional(action),
  })
  .check(
    z.refine(validPlan),
    z.refine(
      ({ action, actions }) =>
        action === undefined ||
        (actions.length === 1 && action.kind === actions[0]?.kind),
    ),
  )

type Template = Omit<Schemas['AutomationTemplateFields'], PlanFields> &
  Omit<Plan, 'actions'> & {
    action?: Step
    actions?: Step[]
    rule?: Rule
    activatedFromConfigRevision?: number
  }
function validTemplate({ action, actions, ...fields }: Template) {
  if ((action === undefined) === (actions === undefined)) return false
  const steps = action ? [action] : actions
  return (
    steps !== undefined &&
    fields.trigger.schedule === undefined &&
    steps.every(
      ({ kind }) =>
        kind !== 'send_channel_message' && kind !== 'send_metric_digest',
    ) &&
    validPlan({ ...fields, actions: steps })
  )
}

export const template: z.ZodMiniType<Template> = z
  .strictObject({
    ...base,
    id,
    action: z.exactOptional(action),
    actions: z.exactOptional(actions),
    rule: z.exactOptional(rule),
    activatedFromConfigRevision: z.exactOptional(positiveRevision),
  })
  .check(z.refine(validTemplate))
