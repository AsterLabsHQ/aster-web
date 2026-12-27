import type { Definition, ItemType, WorkflowSelectionRule } from '../api'
import { fieldsOf } from '../bindings'
import { same } from '../changes'
import { keyOf } from '../new-key'
import { kindOfType, type TypeKind } from './kinds'
import { selectionOf, type WorkflowSelection } from './selection'

// What a person enters about a type.
export type TypeValues = WorkflowSelection & {
  readonly name: string
  readonly kind: TypeKind
  // People can make new items of it.
  readonly offered: boolean
  readonly fieldIds: readonly string[]
  // Its items are sprints, filled through these relations.
  readonly sprint: boolean
  readonly sprintRelationIds: readonly string[]
}

// The picker shows the fields in the order of its choices.
export function fieldChoices(
  definition: Definition,
  type: ItemType | undefined,
) {
  if (!type) return definition.fields
  const chosen = fieldsOf(definition, type)
  return [
    ...chosen,
    ...definition.fields.filter((field) => !chosen.includes(field)),
  ]
}

export function valuesOf(
  definition: Definition,
  type: ItemType | undefined,
): TypeValues {
  return type
    ? {
        name: type.name,
        kind: kindOfType(type),
        offered: type.disabled !== true,
        fieldIds: fieldsOf(definition, type).map(({ id }) => id),
        ...selectionOf(type),
        sprint: type.sprint !== undefined,
        sprintRelationIds: type.sprint?.itemRelationIds ?? [],
      }
    : {
        name: '',
        kind: 'item',
        offered: true,
        fieldIds: [],
        workflowId: '',
        sprint: false,
        sprintRelationIds: [],
      }
}

// A rule edit can survive a refreshed draft. Other settings still belong to
// the latest draft unless the person also edited them.
export function typeValuesIn(
  opened: TypeValues,
  entered: TypeValues,
  current: TypeValues,
): TypeValues {
  const unchangedPlan =
    opened.sprint === entered.sprint &&
    same(opened.sprintRelationIds, entered.sprintRelationIds)
  return {
    ...entered,
    name: opened.name === entered.name ? current.name : entered.name,
    kind: opened.kind === entered.kind ? current.kind : entered.kind,
    offered:
      opened.offered === entered.offered ? current.offered : entered.offered,
    ...(unchangedPlan && {
      sprint: current.sprint,
      sprintRelationIds: current.sprintRelationIds,
    }),
  }
}

// Reordering or keeping local rules does not replace server metadata.
function savedRule(
  rule: WorkflowSelectionRule,
  latest: WorkflowSelectionRule | undefined,
): WorkflowSelectionRule {
  if (!latest) return rule
  const { conditions, businessLineKey: _key, ...saved } = latest
  return {
    ...saved,
    id: rule.id,
    workflowId: rule.workflowId,
    ...(rule.businessLineKey !== undefined && {
      businessLineKey: rule.businessLineKey,
    }),
    ...(rule.conditions && {
      conditions: rule.conditions.map(({ fieldId, equals }) => ({
        ...conditions?.find((one) => one.fieldId === fieldId),
        fieldId,
        equals,
      })),
    }),
  }
}

// The type as it goes into the configuration. What this form does not know stays.
export function typeOf(
  {
    name,
    kind,
    offered,
    workflowId,
    workflowSelectionRules,
    sprint: isSprint,
    sprintRelationIds,
  }: TypeValues,
  before: ItemType | undefined,
  newId: () => string,
): ItemType {
  const id = before?.id ?? newId()
  const {
    isTask: _isTask,
    overallSchedule,
    disabled: _disabled,
    sprint,
    defaultWorkflowId: _workflow,
    workflowSelectionRules: original,
    ...rest
  } = before ?? {
    id,
    key: keyOf('type', id),
    fieldBindings: [],
    roleIds: [],
    workflowIds: [],
  }
  const rules = workflowSelectionRules ?? original
  // The server leaves out what does not hold. So does this, and nothing looks changed.
  return {
    ...rest,
    name: name.trim(),
    ...(kind === 'task' && { isTask: true }),
    ...(kind === 'item' && overallSchedule && { overallSchedule }),
    ...(!offered && { disabled: true }),
    ...(kind === 'item' &&
      isSprint && {
        sprint: { ...sprint, itemRelationIds: sprintRelationIds },
      }),
    ...(workflowId !== '' && { defaultWorkflowId: workflowId }),
    ...(rules &&
      (rules.length > 0 || original?.length === 0) && {
        workflowSelectionRules: rules.map((rule) =>
          savedRule(
            rule,
            original?.find((one) => one.id === rule.id),
          ),
        ),
      }),
  }
}
