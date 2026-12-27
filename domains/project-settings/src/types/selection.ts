import type {
  Condition,
  Definition,
  Field,
  ItemType,
  Workflow,
  WorkflowSelectionRule,
} from '../api'
import { same } from '../changes'
import { availableOptions } from '../defaults/values'
import { conditionHolds, openDeciders } from '../forms/asked'
import { conditionOn } from '../forms/needs'

export const mostRules = 40
export const mostConditions = 8

export type WorkflowSelection = {
  readonly workflowId: string
  readonly workflowSelectionRules?: readonly WorkflowSelectionRule[]
}

export function selectionOf(type: ItemType | undefined): WorkflowSelection {
  const rules = type?.workflowSelectionRules
  return {
    workflowId: type?.defaultWorkflowId ?? '',
    ...(rules && { workflowSelectionRules: rules }),
  }
}

// The ordered list is one decision. A concurrent reorder can change the first match
// even when nobody edited the same condition. Resolve that choice explicitly.
export function selectionIn(
  opened: WorkflowSelection,
  entered: WorkflowSelection,
  current: WorkflowSelection,
) {
  const workflowId =
    entered.workflowId === opened.workflowId
      ? current.workflowId
      : entered.workflowId
  const before = opened.workflowSelectionRules ?? []
  const saved = current.workflowSelectionRules ?? []
  const edits = entered.workflowSelectionRules ?? []
  const rules = same(before, edits) ? saved : edits
  const conflict =
    (opened.workflowId !== current.workflowId &&
      workflowId !== current.workflowId) ||
    (!same(before, saved) && !same(rules, saved))
  return { value: { workflowId, workflowSelectionRules: rules }, conflict }
}

// New bindings are open. A new item can choose only enabled leaves of a select.
export function selectionFields(
  { fields }: Definition,
  type: ItemType,
  fieldIds: readonly string[],
) {
  const bindings = new Map(type.fieldBindings.map((one) => [one.fieldId, one]))
  const fieldBindings = fieldIds.map(
    (fieldId) => bindings.get(fieldId) ?? { fieldId },
  )
  return openDeciders(
    fields.map((field) =>
      field.options ? { ...field, options: availableOptions(field) } : field,
    ),
    [{ ...type, fieldBindings }],
  )
}

export function unusedFields(
  fields: readonly Field[],
  conditions: readonly Condition[],
  keep?: Condition,
) {
  return fields.filter(
    ({ id }) => !conditions.some((one) => one !== keep && one.fieldId === id),
  )
}

export function newRule(
  id: string,
  workflows: readonly Workflow[],
  fields: readonly Field[],
  workflowId: string,
): WorkflowSelectionRule {
  const next = workflows.find((one) => one.id !== workflowId)
  const first = conditionOn(fields.at(0))
  return {
    id,
    workflowId: next?.id ?? workflowId,
    ...(first && { conditions: [first] }),
  }
}

export function selectionProblem(
  { workflowId, workflowSelectionRules: rules = [] }: WorkflowSelection,
  fields: readonly Field[],
  workflows: readonly Workflow[],
) {
  const bound = (id: string) => workflows.some((one) => one.id === id)
  if (
    (rules.length > 0 || workflows.length > 0 || workflowId !== '') &&
    !bound(workflowId)
  )
    return { kind: 'default' } as const
  if (
    rules.length > mostRules ||
    new Set(rules.map(({ id }) => id)).size !== rules.length
  )
    return { kind: 'rules' } as const
  for (const [index, rule] of rules.entries()) {
    const number = index + 1
    if (!bound(rule.workflowId)) return { kind: 'workflow', number } as const
    const { conditions = [] } = rule
    if (
      (rule.businessLineKey === undefined && conditions.length === 0) ||
      conditions.length > mostConditions ||
      new Set(conditions.map(({ fieldId }) => fieldId)).size !==
        conditions.length ||
      !conditions.every((one) => conditionHolds(one, fields))
    )
      return { kind: 'condition', number } as const
  }
  return undefined
}
