import { newKey } from '@aster/platform/browser'
import { HttpError } from '@aster/transport'
import { connectPeople } from '@aster/transport/people'
import { connectRecords } from '@aster/transport/records'
import type {
  LifecycleRefusal,
  RecordRefusal,
  RecordsApi,
} from '@aster/work-items'
import { orNull, settle, type Server } from './guard'

const incomplete = new Set([
  'required_field',
  'transition_required_field',
  'detail_form_required_field',
  'create_form_required_field',
  'create_form_required_role',
  'business_line_required',
])
export function itemRefusal(code: string): RecordRefusal | undefined {
  if (incomplete.has(code)) return 'incomplete'
  switch (code) {
    case 'business_line_default_unavailable':
    case 'business_line_default_ambiguous':
    case 'business_line_create_field_hidden':
    case 'invalid_business_line':
    case 'invalid_business_line_default_choice':
      return 'stale'
    case 'form_field_hidden':
    case 'form_field_read_only':
      return 'closed'
    case 'record_archived':
    case 'record_not_found':
    case 'not_found':
      return 'gone'
    case 'forbidden':
    case 'field_write_forbidden':
    case 'record_action_forbidden':
    case 'record_frozen':
    case 'record_terminated':
    case 'record_lifecycle_topology_authority_required':
      return 'forbidden'
    default:
      return undefined
  }
}
export function recordRefusal(error: unknown): RecordRefusal {
  if (!(error instanceof HttpError))
    // The contract does not allow it, so it was not even sent.
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  if (error.recovery === 'diff') return 'stale'
  const refusal = itemRefusal(error.code)
  if (refusal !== undefined) return refusal
  switch (error.status) {
    case 400:
      return 'invalid'
    case 403:
      return 'forbidden'
    case 404:
      return 'gone'
    default:
      return 'failed'
  }
}

export function copyRefusal(error: unknown) {
  if (error instanceof HttpError) {
    if (error.code === 'copy_subtask_limit_exceeded') return 'limit'
    if (error.code === 'idempotency_conflict') return 'conflict'
  }
  return recordRefusal(error)
}
export function typeRefusal(error: unknown) {
  if (
    error instanceof HttpError &&
    (error.status === 409 || error.code.startsWith('record_type_change_'))
  ) {
    if (error.code === 'stale_workflow_migration_preview') return 'stalePreview'
    if (error.code === 'stale_revision') return 'stale'
    return { issue: error.code }
  }
  return recordRefusal(error)
}
export function moveRefusal(error: unknown) {
  if (error instanceof HttpError) {
    if (error.code === 'stale_record_move_preview') return 'stalePreview'
    if (error.code === 'idempotency_conflict') return 'conflict'
    if (error.code === 'stale_revision') return 'stale'
    if (
      error.code.startsWith('record_move_') ||
      error.code === 'project_not_found' ||
      error.code === 'project_unpublished' ||
      error.code === 'record_was_moved' ||
      error.status === 409
    )
      return { issue: error.code }
  }
  return recordRefusal(error)
}
export function restoreRefusal(error: unknown) {
  if (!(error instanceof HttpError)) return 'failed'
  switch (error.code) {
    case 'record_unarchive_blocked':
      return 'unarchiveBlocked'
    case 'record_restore_blocked':
      return 'restoreBlocked'
    case 'stale_revision':
      return 'stale'
    case 'record_not_found':
      return 'gone'
    case 'project_admin_required':
    case 'record_action_forbidden':
      return 'forbidden'
    default:
      if (error.status === 404) return 'gone'
      return error.status === 403 ? 'forbidden' : 'failed'
  }
}

export function lifecycleRefusal(error: unknown): LifecycleRefusal {
  if (error instanceof HttpError) {
    switch (error.code) {
      case 'record_was_moved':
        return 'moved'
      case 'record_has_active_children':
        return 'children'
      case 'record_has_active_successor':
        return 'successor'
      case 'record_already_completed':
        return 'completed'
      case 'record_termination_blocked':
        return 'terminationBlocked'
      case 'record_archive_blocked':
        return 'archiveBlocked'
      case 'record_delete_blocked':
        return 'deleteBlocked'
      case 'record_frozen':
        return 'frozen'
      case 'record_terminated':
        return 'terminated'
      case 'record_archived':
        return 'archived'
    }
    if (error.status === 400) return 'invalid'
  }
  return restoreRefusal(error)
}

export function openEdits({
  token,
  guard,
}: Server): Pick<
  RecordsApi,
  'members' | 'readStep' | 'readCreateForm' | 'create' | 'change' | 'newKey'
> {
  const api = connectRecords(token)
  const people = connectPeople(token)
  const settled = settle(guard, recordRefusal)
  return {
    readStep: (place, signal) => orNull(guard(api.readRecord(place, signal))),
    members: (projectId, signal) =>
      guard(people.listMembers(projectId, signal)),
    readCreateForm: async (projectId, typeId, signal) => {
      const form = await guard(
        api.readCreateForm({ projectId, typeId }, signal),
      )
      if (
        form.businessLine ||
        form.workflowSelectionRules?.some(
          (rule) => rule.businessLineKey !== undefined,
        ) !== true
      )
        return form
      // A type can route by line without configuring its own creation policy.
      const directory = await guard(api.readBusinessLines(projectId, signal))
      return {
        ...form,
        businessLine: {
          createMode: 'optional',
          directoryRevision: directory.revision,
          assignmentOnly: true,
          options: directory.items.filter((one) => one.effectiveActive),
        },
      }
    },
    create: (projectId, key, { typeId, configRevision, title, change }) =>
      settled(
        api.createRecord(projectId, key, {
          typeId,
          expectedConfigRevision: configRevision,
          title,
          ...change,
        }),
      ),
    change: (place, revision, change) =>
      settled(api.changeRecord(place, { ...change, revision })),
    newKey,
  }
}
