import type { Assignment, Refusal } from './api'

export function byKind(kind: Assignment) {
  switch (kind) {
    case 'assignee':
      return 'handoverAssignees'
    case 'roles':
      return 'handoverRoles'
    case 'nodeOwners':
      return 'handoverNodes'
  }
}

export function refusal(code: Refusal) {
  switch (code) {
    case 'changed':
      return 'handoverStale'
    case 'busy':
      return 'handoverBusy'
    case 'members':
      return 'handoverMembers'
    case 'types':
      return 'handoverTypeLimit'
    case 'kinds':
      return 'handoverPickKind'
    case 'forbidden':
      return 'handoverAdmin'
    case 'gone':
      return 'memberGone'
    case 'connection':
      return 'handoverConnection'
    case 'failed':
      return 'recordFailed'
  }
}

// Messages in the batch can contain server text. Only the code chooses our explanation.
export function reason(code: string | undefined) {
  switch (code) {
    case 'record_archived':
      return 'handoverArchived'
    case 'record_frozen':
      return 'handoverFrozen'
    case 'record_terminated':
      return 'handoverEnded'
    case 'handover_role_forbidden':
      return 'handoverRoleForbidden'
    case 'handover_role_required':
      return 'handoverRoleRequired'
    case 'handover_node_required':
      return 'handoverNodeRequired'
    case 'node_assignees_edit_forbidden':
      return 'handoverLinked'
    case 'invalid_node_assignee':
    case 'invalid_node_assignees':
      return 'handoverInvalidOwner'
    case 'invalid_record_role':
      return 'handoverInvalidRole'
    case 'invalid_role_member':
      return 'handoverRoleMember'
    case 'invalid_assignee':
      return 'handoverInvalidAssignee'
    case 'stale_revision':
      return 'handoverItemChanged'
    case 'project_admin_required':
      return 'handoverAdmin'
    case 'handover_member_unavailable':
      return 'handoverMembers'
    case 'record_not_found':
      return 'memberGone'
    case 'record_batch_failed':
      return 'handoverInterrupted'
    case undefined:
    default:
      return 'handoverUnknown'
  }
}
