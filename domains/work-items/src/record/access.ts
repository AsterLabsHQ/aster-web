import type { RecordSnapshot } from './api'

export function itemAccess(
  record: Pick<RecordSnapshot, 'freeze' | 'termination' | 'archivedAt'>,
  viewer: boolean,
) {
  const comments = !viewer && record.archivedAt === undefined
  return {
    comments,
    edit:
      comments &&
      record.freeze === undefined &&
      record.termination === undefined,
  }
}
