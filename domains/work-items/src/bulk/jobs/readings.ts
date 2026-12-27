import type { Reading } from '@aster/platform'
import type { NavTarget, ReturnFocus } from '@aster/ui'
import type { ExportApi } from '../../export/api'
import type { BatchJob, BatchRejection, BulkApi } from '../api'

export type BatchContext = {
  readonly api: BulkApi
  readonly projectId: string
  readonly watch: ExportApi['watch']
  readonly linkTo: (id: string) => NavTarget
  readonly focus?: ReturnFocus
  readonly name?: ((id: string) => string | undefined) | undefined
  readonly select?: ((ids: readonly string[]) => void) | undefined
}

type Source = Pick<BatchContext, 'api' | 'projectId'>

export function history({
  api,
  projectId,
}: Source): Reading<readonly BatchJob[] | string> {
  return {
    kind: 'preview',
    name: ['bulk-history', projectId],
    staleTime: 0,
    read: (signal) => api.list(projectId, signal),
  }
}

export function detail(
  { api, projectId }: Source,
  id: string,
): Reading<BatchJob | string> {
  return {
    kind: 'preview',
    name: ['bulk-job', projectId, id],
    staleTime: 0,
    read: (signal) => api.read(projectId, id, signal),
  }
}

export function rejections(
  { api, projectId }: Source,
  id: string,
  opening: string,
): Reading<readonly BatchRejection[] | string> {
  return {
    kind: 'preview',
    name: ['bulk-rejections', projectId, id, opening],
    staleTime: Infinity,
    read: (signal) => api.rejections(projectId, id, signal),
  }
}
