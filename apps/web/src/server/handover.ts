import type { HandoverApi, HandoverRefusal } from '@aster/spaces/members'
import { HttpError } from '@aster/transport'
import { connectHandover } from '@aster/transport/members'
import { settle, type Server } from './guard'

export function handoverRefusal(error: unknown): HandoverRefusal {
  if (
    !(error instanceof HttpError) ||
    error.status >= 500 ||
    error.status === 429
  )
    return 'connection'
  if (error.status === 409 && error.recovery === 'repreview') return 'changed'
  if (error.status === 403) return 'forbidden'
  if (error.status === 404) return 'gone'
  switch (error.code) {
    case 'record_batch_busy':
      return 'busy'
    case 'invalid_handover_members':
    case 'handover_member_unavailable':
      return 'members'
    case 'invalid_handover_kinds':
      return 'kinds'
    case 'invalid_handover_types':
      return 'types'
    default:
      return 'failed'
  }
}

export function openHandover(
  { token, guard }: Server,
  watch: HandoverApi['watch'],
): HandoverApi {
  const api = connectHandover(token)
  const settled = settle(guard, handoverRefusal)
  return {
    watch,
    preview: (project, input, signal) =>
      settled(api.previewMemberHandover(project, input, signal)),
    start: (project, input) =>
      settled(api.createMemberHandover(project, input)),
    batch: (project, id, signal) =>
      settled(api.getRecordBatch(project, id, signal)),
    rejections: (project, id, signal) =>
      settled(api.listRecordBatchRejections(project, id, signal)),
  }
}
