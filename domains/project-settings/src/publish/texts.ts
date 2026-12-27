import type { Message, useMessages } from '@aster/i18n/project-settings'
import type { IconName } from '@aster/ui/icons'
import type { Change, ChangeKind, Issue } from '../api'

type Translate = ReturnType<typeof useMessages>

// What the server calls the parts of the configuration.
const parts: Readonly<Record<ChangeKind, Message>> = {
  type: 'partType',
  field: 'partField',
  role: 'partRole',
  relation: 'partRelation',
  workflow: 'partWorkflow',
  form: 'partForm',
  rollup: 'partRollup',
  hierarchy_tree: 'partHierarchy',
  aggregate_field: 'partAggregate',
  node_resource: 'partNode',
  task_resource: 'partTask',
  review_element: 'partReview',
}

const partMessages = new Map<string, Message>(Object.entries(parts))

export function changeLook(
  t: Translate,
  { kind, action }: Change,
): { readonly icon: IconName; readonly text: string } {
  const message = partMessages.get(kind)
  const part = message === undefined ? kind : t(message)
  switch (action) {
    case 'added':
      return { icon: 'Plus', text: t('changeAdded', { part }) }
    case 'updated':
      return { icon: 'Pencil', text: t('changeUpdated', { part }) }
    case 'removed':
      return { icon: 'X', text: t('changeRemoved', { part }) }
  }
  return { icon: 'FileText', text: [part, action].join(' · ') }
}

// The reasons that a person can do something about.
const reasons = new Map<string, Message>([
  ['field_in_use', 'issueFieldKind'],
  ['option_in_use', 'issueOption'],
  ['invalid_project_field_default', 'issueDefault'],
  ['field_option_disabled', 'issueOptionDisabled'],
  ['field_option_has_children', 'issueOptionParent'],
  ['type_in_use', 'issueType'],
  ['invalid_module', 'issueNavigation'],
  ['invalid_workflow_status', 'issueStatus'],
  ['invalid_field', 'issueFieldSettings'],
  ['invalid_field_option', 'issueOptionSettings'],
  ['invalid_project_workflow_node', 'issueNodeSettings'],
  ['invalid_project_workflow_graph', 'issueGraph'],
  ['invalid_project_transition_role', 'issueMoveRole'],
  ['invalid_project_transition_form', 'issueMoveForm'],
  ['invalid_field_access_roles', 'issueFieldRole'],
  ['invalid_permission_group_references', 'issueGroups'],
  ['invalid_project_form_condition', 'issueCondition'],
  ['invalid_project_node_role', 'issueNodeRole'],
  ['invalid_project_node_form', 'issueNodeForm'],
  ['invalid_project_node_graph', 'issueNodeGraph'],
  ['invalid_project_node_branch', 'issueNodeBranch'],
  ['invalid_project_node_condition', 'issueNodeCondition'],
  ['project_node_activity_dependency_cycle', 'issueNodeOrder'],
  ['project_node_schedule_rule_cycle', 'issueNodeOrder'],
  ['invalid_role_default_rule', 'issueRoleRule'],
  ['invalid_role_appearance_policy', 'issueRoleRule'],
  ['invalid_workflow_selection_rule', 'issueRule'],
  ['invalid_workflow_selection_condition', 'issueWorkflowCondition'],
  ['relation_in_use', 'issueRelation'],
  ['relation_limit_in_use', 'issueRelationLimit'],
  ['relation_filter_in_use', 'issueRelationFilter'],
  ['invalid_project_relation_filter', 'issueRelationFilter'],
  ['record_hierarchy_parent_exists', 'issueParents'],
  ['record_hierarchy_cycle', 'issueParents'],
  ['record_hierarchy_too_deep', 'issueDepth'],
  ['compound_field_in_use', 'issueCompound'],
  ['required_field_has_missing_values', 'issueRequired'],
  ['pinned_attachment_field_in_use', 'issueAttachment'],
])

export function issueText(t: Translate, { code }: Issue) {
  const reason = reasons.get(code)
  return reason === undefined ? t('issueOther', { code }) : t(reason)
}
