import type { Message } from '@aster/i18n/work-items'
import type { TypeRefusal } from './api'

const issues = new Map<string, Message>([
  ['record_type_change_blocked', 'changeTypeBlocked'],
  ['record_type_change_has_plan', 'changeTypePlan'],
  ['record_type_change_bound_task', 'changeTypeBound'],
  ['record_type_change_has_cross_space_links', 'changeTypeCross'],
  ['type_change_requires_administrator', 'changeTypeAdmin'],
  ['form_field_hidden', 'recordClosed'],
  ['form_field_read_only', 'recordClosed'],
  ['required_field', 'changeTypeMissing'],
  ['create_form_required_field', 'changeTypeMissing'],
])

export function issueText(code: string): Message {
  return issues.get(code) ?? 'changeTypeBlocked'
}

const refusals: Readonly<Record<Extract<TypeRefusal, string>, Message>> = {
  stale: 'changeTypeUpdated',
  stalePreview: 'changeTypeUpdated',
  forbidden: 'recordForbidden',
  incomplete: 'changeTypeMissing',
  closed: 'recordClosed',
  invalid: 'recordInvalid',
  gone: 'recordGone',
  failed: 'recordFailed',
}

export function refusalText(reason: TypeRefusal): Message {
  return typeof reason === 'string' ? refusals[reason] : issueText(reason.issue)
}
