import type { RecordRow } from '../record/api'
import { fieldPrefix, task } from '../record/definition'
import { itemAccess } from '../record/access'
import type { WorkItemChange } from '../types'

// A transition can be allowed independently of an ordinary edit.
export function canMove(row: RecordRow, to: string, batch: boolean) {
  const target = allowedStep(row, to, batch)
  return (
    target !== undefined &&
    target.requiresForm !== true &&
    target.willArchive !== true
  )
}

export function allowedStep(row: RecordRow, to: string, batch: boolean) {
  if (
    !itemAccess(row, false).edit ||
    row.hasNodeFlow === true ||
    !row.actions.transition ||
    (batch && (!row.batchAllowed || !row.actions.batchUpdate))
  )
    return
  return row.targets.find(({ status, allowed }) => status === to && allowed)
}

export function writable(row: RecordRow, field: string) {
  if (!itemAccess(row, false).edit || !row.actions.update) return false
  if (
    field === 'title' ||
    field === task.owner ||
    field === task.schedule ||
    field === task.estimate
  )
    return true
  return (
    field.startsWith(fieldPrefix) &&
    row.writableFieldIds.includes(field.slice(fieldPrefix.length))
  )
}

export function soleOwner(row: RecordRow, member: string) {
  return row.assigneeIds.length === 1 && row.assigneeIds[0] === member
}

// Already completed rows need no transition, even with an older pinned status ID.
export function unfinished(rows: readonly RecordRow[]) {
  return rows.filter((row) => row.statusCategory !== 'done')
}

// The same check covers direct edits, pastes, undo and the selection bar.
export function denied(
  row: RecordRow,
  { title, status, values }: WorkItemChange['patch'],
  batch: boolean,
) {
  if (batch && !row.actions.batchUpdate) return 'forbidden'
  if (title !== undefined && !writable(row, 'title')) return 'forbidden'
  for (const id of values?.keys() ?? [])
    if (!writable(row, id)) return 'forbidden'
  if (status !== undefined && !canMove(row, status, batch)) return 'step'
  return
}
