import type { RecordRow } from '../record/api'
import { soleOwner } from '../records/rights'
import type { BatchInput, BatchPreview } from './api'
import { reference } from './model'
import { reasonMessage } from './reason'

// Assign to me replaces the set of owners. A shared assignment still changes.
export function assignment(
  rows: readonly RecordRow[],
  member: string,
  expectedConfigRevision: number,
): BatchInput {
  const items = rows.flatMap((row) =>
    soleOwner(row, member)
      ? []
      : [{ ...reference(row), assigneeIds: [member] }],
  )
  return { action: 'update', expectedConfigRevision, items }
}

export function immediate(preview: BatchPreview) {
  return (
    preview.canApply &&
    preview.previewHash !== undefined &&
    preview.items.length > 0 &&
    preview.items.every((item) => item.allowed && item.willArchive !== true)
  )
}

export function changedSincePreview(code?: string) {
  const message = reasonMessage(code)
  return message === 'bulkConflict' || message === 'bulkConflictKey'
}
