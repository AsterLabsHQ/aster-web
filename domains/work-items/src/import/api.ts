import type { CancellationSignal, LocalFile } from '@aster/platform'
import type { ReactNode } from 'react'

export type ImportMode = 'create' | 'update'
export type ImportFormat = 'csv' | 'xlsx'
export type ImportMapping = {
  readonly index: number
  readonly target?: string
  readonly ignored?: boolean
}
export type ImportColumn = ImportMapping & {
  readonly rawHeader: string
  readonly labelHeader?: string
  readonly targetName?: string
  readonly targetKind?: string
  readonly status: 'matched' | 'ignored' | 'error'
  readonly warningCode?: string
  readonly errorCode?: string
}
type ImportRowError = {
  readonly rowNumber: number
  readonly column?: string
  readonly code: string
}
type Summary = {
  readonly mappingRevision: number
  readonly totalRows: number
  readonly errorRows: number
  readonly unchangedRows: number
  readonly columns: readonly ImportColumn[]
  readonly previewHash?: string
}
export type ImportPreview = Summary & {
  readonly importId: string
  readonly configRevision: number
  readonly creatableRows: number
  readonly updatableRows: number
  readonly columnErrors: readonly ImportColumn[]
  readonly rowErrors: readonly ImportRowError[]
}
export type ImportSession = Summary & {
  readonly id: string
  readonly projectId: string
  readonly typeId: string
  readonly fileName: string
  readonly fileFormat: ImportFormat
  readonly mode: ImportMode
  readonly status:
    | 'pending'
    | 'running'
    | 'succeeded'
    | 'partially_succeeded'
    | 'failed'
    | 'canceled'
  readonly validRows: number
  readonly createdRows: number
  readonly updatedRows: number
  readonly skippedRows: number
  readonly failedRows: number
  readonly queuedAt?: string
  readonly errorCode?: string
}

type Answer = Promise<ImportSession | string>
export type ImportApi = {
  readonly newKey: () => string
  readonly template: (
    projectId: string,
    typeId: string,
    format: ImportFormat,
  ) => Promise<string | undefined>
  readonly create: (
    projectId: string,
    typeId: string,
    mode: ImportMode,
    file: LocalFile,
    format: ImportFormat,
  ) => Answer
  readonly mapping: (
    projectId: string,
    id: string,
    expectedMappingRevision: number,
    columns: ImportMapping[],
  ) => Answer
  readonly preview: (
    projectId: string,
    id: string,
  ) => Promise<ImportPreview | string>
  readonly apply: (
    projectId: string,
    id: string,
    previewHash: string,
    key: string,
  ) => Answer
  readonly read: (
    projectId: string,
    id: string,
    signal: CancellationSignal,
  ) => Answer
  readonly cancel: (projectId: string, id: string) => Answer
  readonly errors: (
    projectId: string,
    id: string,
    format: ImportFormat,
  ) => Promise<string | undefined>
  readonly watch: (
    id: string,
    render: (finish: () => void) => ReactNode,
  ) => void
}
