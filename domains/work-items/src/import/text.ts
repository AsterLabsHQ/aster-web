import type { Message } from '@aster/i18n/record-files'
import type { ImportColumn, ImportSession } from './api'

const reasons = new Map<string, Message>([
  ['unknown_column', 'importUnknownColumn'],
  ['field_write_forbidden', 'importLocked'],
  ['form_field_hidden', 'importHidden'],
  ['form_field_read_only', 'importLocked'],
  ['missing_identifier_column', 'importIdentifier'],
  ['conflicting_identifier_mapping', 'importConflict'],
  ['duplicate_import_record', 'importDuplicate'],
  ['import_row_changed', 'importChanged'],
  ['record_import_concurrency_limit', 'importBusy'],
  ['record_import_session_limit', 'importOpen'],
  ['record_import_not_cancelable', 'importEnded'],
  ['record_import_authorization_changed', 'importForbidden'],
  ['nothing_to_import', 'importNothing'],
  ['invalid_import_file', 'importUnreadable'],
  ['empty_import_file', 'importEmpty'],
  ['invalid_import_format', 'importWrongKind'],
  ['import_file_too_large', 'importTooLarge'],
  ['import_row_limit_exceeded', 'importTooLarge'],
  ['import_column_limit_exceeded', 'importTooLarge'],
  ['import_canceled', 'importStopped'],
  ['required_field', 'importRequired'],
  ['create_form_required_field', 'importRequired'],
  ['invalid_field_value', 'importValue'],
  ['invalid_field_option', 'importOption'],
  ['ambiguous_field_option', 'importOption'],
  ['invalid_member', 'importMember'],
  ['invalid_date', 'importDate'],
  ['invalid_schedule', 'importDate'],
  ['invalid_schedule_date', 'importDate'],
  ['missing_record_identifier', 'importNoItem'],
  ['invalid_record_identifier', 'importNoItem'],
  ['invalid_parent_reference', 'importParent'],
  ['invalid_hierarchy_parent_type', 'importParent'],
  ['parent_row_failed', 'importParentRow'],
  ['forbidden', 'importForbidden'],
  ['gone', 'importGone'],
  ['expired', 'importExpired'],
  ['too_large', 'importTooLarge'],
  ['wrong_kind', 'importWrongKind'],
  ['unreadable', 'importUnreadable'],
  ['connection', 'importConnection'],
  ['stale_revision', 'importStale'],
  ['stale_import_preview', 'importStalePreview'],
  ['multiple', 'importOneFile'],
])

export function reason(code: string | undefined): Message {
  return reasons.get(code ?? '') ?? 'importUnknown'
}

export function problem(column: ImportColumn) {
  if (column.status === 'error' || column.errorCode !== undefined)
    return reason(column.errorCode)
  if (column.warningCode !== undefined) return reason(column.warningCode)
  return
}

const states: Record<ImportSession['status'], Message> = {
  pending: 'importRunning',
  running: 'importRunning',
  succeeded: 'importDone',
  partially_succeeded: 'importPartial',
  failed: 'importFailed',
  canceled: 'importCanceled',
}
export function resultTitle(session: ImportSession) {
  return states[session.status]
}
