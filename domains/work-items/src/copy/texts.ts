import type { Message } from '@aster/i18n/work-items'
import type { CopyRefusal } from './api'

const copyMessages: Readonly<Record<CopyRefusal, Message>> = {
  limit: 'duplicateLimit',
  forbidden: 'duplicateForbidden',
  gone: 'duplicateGone',
  failed: 'duplicateFailed',
  invalid: 'duplicateInvalid',
  closed: 'duplicateInvalid',
  incomplete: 'duplicateInvalid',
  stale: 'recordStale',
  conflict: 'duplicateConflict',
}
export function copyMessage(reason: CopyRefusal) {
  return copyMessages[reason]
}

export function droppedFields(
  ids: readonly string[],
  fields: readonly { id: string; name: string }[],
) {
  const names = new Map(fields.map((field) => [field.id, field.name]))
  const known = ids.flatMap((id) => names.get(id) ?? [])
  return { known, unknown: ids.length - known.length }
}
