import type { CancellationSignal } from '@aster/platform'
import type { ReactNode } from 'react'
import type { RecordQuestion } from '../record/api'

export type ExportJob = {
  readonly id: string
  readonly status: 'queued' | 'running' | 'ready' | 'failed' | 'canceled'
  readonly format: 'csv' | 'xlsx'
  readonly exportedRows: number
  readonly totalRows?: number
  readonly sizeBytes?: number
  readonly expiresAt: string
  readonly errorCode?: string
}
export function running(job: ExportJob) {
  return job.status === 'queued' || job.status === 'running'
}
export type ExportInput = {
  readonly format: ExportJob['format']
  readonly importable: boolean
  readonly columns: string[]
} & (
  | { readonly query: Omit<RecordQuestion, 'projectId' | 'fieldIds'> }
  | { readonly recordIds: string[] }
)

export type ExportApi = {
  readonly create: (
    projectId: string,
    input: ExportInput,
  ) => Promise<ExportJob | string>
  readonly list: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<readonly ExportJob[] | string>
  readonly read: (
    projectId: string,
    id: string,
    signal: CancellationSignal,
  ) => Promise<ExportJob | string>
  readonly cancel: (
    projectId: string,
    id: string,
  ) => Promise<ExportJob | string>
  readonly download: (
    projectId: string,
    id: string,
  ) => Promise<string | undefined>
  readonly watch: (
    id: string,
    render: (finish: () => void) => ReactNode,
  ) => void
}
