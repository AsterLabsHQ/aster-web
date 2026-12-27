import { longestName } from '../limits'
import { afterSteps, validPlan, isRecurring } from './plan'
import type {
  AutomationDefinition,
  Context,
  Executor,
  Member,
  Rule,
  RuleInput,
  Step,
} from './port'
import { canEditConditions, writeConditions } from './predicates'
import {
  stepEntries,
  stepEntry,
  triggerEntries,
  triggerEntry,
} from './registry'

export function ruleNameProblem(name: string) {
  const length = Array.from(name.trim()).length
  return length === 0 ? 'missing' : length > longestName ? 'long' : undefined
}

export type Row = { readonly id: string; readonly value: Step }
export type Form = Omit<RuleInput, 'actions'> & {
  readonly rows: readonly Row[]
}
export type Options = {
  readonly definition: AutomationDefinition
  readonly executors: readonly Executor[]
  readonly members: readonly Member[]
}

export function contextOf(
  { definition, executors, members }: Options,
  {
    trigger,
    installationId,
    conditions,
  }: Pick<Form, 'trigger' | 'installationId'> &
    Partial<Pick<Form, 'conditions'>>,
): Context {
  return {
    definition,
    trigger,
    conditionCount: conditions?.length ?? 0,
    members,
    executor: executors.find(({ id }) => id === installationId),
  }
}

export function canOpen(rule: Rule) {
  return (
    !!triggerEntry(rule.trigger.eventType) &&
    validPlan(rule) &&
    (isRecurring(rule.trigger) ||
      rule.actions.every((step) => !!stepEntry(step.kind)))
  )
}

// Decide on the whole revision before offering any controls. A partially
// editable rule must never be replaced by the parts this editor understands.
export function formOf(options: Options, rule?: Rule): Form | undefined {
  if (!rule) {
    const first = triggerEntries.at(0)
    const step = stepEntries.at(0)
    if (!first || !step) return undefined
    const initial = {
      installationId:
        options.executors.length === 1 ? (options.executors[0]?.id ?? '') : '',
      trigger: { eventType: first.id },
    }
    const context = contextOf(options, initial)
    return {
      ...initial,
      name: '',
      enabled: true,
      expectedRevision: 0,
      conditionMatch: 'all',
      conditions: [],
      trigger: first.start(context),
      rows: [{ id: '0', value: step.start(context) }],
    }
  }
  if (!canOpen(rule)) return undefined
  const context = contextOf(options, rule)
  const trigger = triggerEntry(rule.trigger.eventType)?.read(
    rule.trigger,
    context,
  )
  if (!trigger || !canEditConditions(context, rule.conditions)) return undefined
  const rows: Row[] = []
  for (const step of rule.actions) {
    const value = isRecurring(trigger)
      ? step
      : stepEntry(step.kind)?.read(step, context)
    if (!value) return undefined
    rows.push({ id: String(rows.length), value })
  }
  const {
    revision,
    name,
    enabled,
    installationId,
    conditions,
    conditionMatch,
  } = rule
  return {
    expectedRevision: revision,
    name,
    enabled,
    installationId,
    trigger,
    conditions,
    conditionMatch,
    rows,
  }
}

export function inputOf(form: Form, context: Context): RuleInput | undefined {
  const { rows, trigger, conditions, name, ...settings } = form
  const event = triggerEntry(trigger.eventType)
  if (
    ruleNameProblem(name) ||
    !context.executor ||
    !event ||
    event.problem(trigger, context)
  )
    return undefined
  if (
    rows.length === 0 ||
    rows.length > 10 ||
    !validPlan({
      trigger,
      conditions,
      conditionMatch: settings.conditionMatch,
      actions: rows.map((row) => row.value),
    })
  )
    return undefined
  const written = writeConditions(context, conditions)
  if (!written) return undefined
  const actions: Step[] = []
  for (const { value } of rows) {
    if (isRecurring(trigger)) {
      actions.push(value)
      continue
    }
    const entry = stepEntry(value.kind)
    const current = afterSteps(context, actions)
    if (!entry || entry.problem(value, current)) return undefined
    if (entry.maxOne && actions.some((step) => step.kind === entry.id))
      return undefined
    actions.push(entry.write(value, current))
  }
  return {
    ...settings,
    name: name.trim(),
    trigger: event.write(trigger, context),
    conditions: written,
    actions,
  }
}
