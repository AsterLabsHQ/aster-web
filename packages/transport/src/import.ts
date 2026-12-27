import * as z from 'zod/mini'
import type { Bytes } from './bytes'
import type { operations } from './contract'
import { encodeForm, isBlob } from './form'
import { createTransport, type Cancellation, type Token } from './index'
import {
  fileSHA256,
  id,
  moment,
  positiveRevision,
  read,
  recordId,
  send,
  type Body,
  type Query,
  type Registry,
  type Schemas,
} from './operations'

const format = z.enum(['csv', 'xlsx'])
const mode = z.enum(['create', 'update'])
type Form =
  operations['createRecordImport']['requestBody']['content']['multipart/form-data']
type Upload = Required<Omit<Form, 'file' | 'sourceFormat'>> & { file: Bytes }
const upload: z.ZodMiniType<Upload> = z.strictObject({
  typeId: id,
  format,
  mode,
  file: z.custom<Bytes>(isBlob),
})
const index = z.int().check(z.nonnegative())
type Mapping = Required<Body<'updateRecordImportMapping'>>
const mapping: z.ZodMiniType<Mapping> = z.strictObject({
  expectedMappingRevision: positiveRevision,
  columns: z
    .array(
      z.strictObject({
        index,
        target: z.exactOptional(z.string().check(z.maxLength(256))),
        ignored: z.exactOptional(z.boolean()),
      }),
    )
    .check(z.minLength(1), z.maxLength(200)),
})
const apply: z.ZodMiniType<Body<'applyRecordImport'>> = z.strictObject({
  previewHash: fileSHA256,
})

const text = z.exactOptional(z.string())
const column = z.strictObject({
  index,
  rawHeader: z.string(),
  labelHeader: text,
  target: text,
  targetName: text,
  targetKind: text,
  ignored: z.exactOptional(z.boolean()),
  status: z.enum(['matched', 'ignored', 'error']),
  errorCode: text,
  errorMessage: text,
  warningCode: text,
  warningMessage: text,
})
const rows = z.int().check(z.nonnegative(), z.maximum(5000))
const summary = {
  mappingRevision: positiveRevision,
  columns: z.array(column),
  totalRows: rows,
  errorRows: rows,
  unchangedRows: rows,
}
const date = z.exactOptional(moment)
const session: z.ZodMiniType<Schemas['RecordImportSession']> = z.strictObject({
  ...summary,
  id: recordId,
  projectId: id,
  typeId: id,
  mode,
  sourceFormat: z.literal('ones'),
  fileFormat: format,
  fileName: z.string(),
  headerMode: z.enum(['id', 'name']),
  headerRows: z.literal([1, 2]),
  status: z.enum([
    'pending',
    'running',
    'succeeded',
    'partially_succeeded',
    'failed',
    'canceled',
  ]),
  validRows: rows,
  createdRows: rows,
  updatedRows: rows,
  failedRows: rows,
  skippedRows: rows,
  previewHash: z.exactOptional(fileSHA256),
  previewConfigRevision: z.exactOptional(positiveRevision),
  previewMappingRevision: z.exactOptional(positiveRevision),
  previewedAt: date,
  queuedAt: date,
  startedAt: date,
  finishedAt: date,
  canceledAt: date,
  errorCode: text,
  createdAt: moment,
  updatedAt: moment,
  expiresAt: moment,
})
const preview: z.ZodMiniType<Schemas['RecordImportPreviewResult']> =
  z.strictObject({
    ...summary,
    importId: recordId,
    configRevision: positiveRevision,
    creatableRows: rows,
    updatableRows: rows,
    previewHash: text,
    columnErrors: z.array(column),
    rowErrors: z.array(
      z.strictObject({
        rowNumber: z.int().check(z.positive()),
        column: text,
        code: z.string(),
        message: z.string(),
      }),
    ),
  })
const path = '/open/v1/projects/{projectId}/record-imports'
const one = path + '/{importId}'
const response = {
  media: [
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
}
const registry: Registry = [
  [
    'downloadRecordImportTemplate',
    {
      ...read('/open/v1/projects/{projectId}/record-import-template'),
      query: ['typeId', 'format'],
      response,
    },
  ],
  [
    'createRecordImport',
    {
      ...send('POST', path, upload),
      encode: encodeForm,
      statuses: [201],
      timeoutMs: 120_000,
    },
  ],
  [
    'updateRecordImportMapping',
    {
      ...send('PUT', one + '/mapping', mapping),
      preconditions: ['expectedMappingRevision'],
      conflicts: { stale_revision: 'diff' },
    },
  ],
  ['previewRecordImport', send('POST', one + ':preview', z.undefined())],
  [
    'applyRecordImport',
    {
      ...send('POST', one + ':apply', apply),
      statuses: [202],
      idempotency: true,
      conflicts: {
        stale_import_preview: 'repreview',
        idempotency_conflict: 'stop',
      },
    },
  ],
  ['getRecordImport', read(one)],
  ['cancelRecordImport', send('POST', one + ':cancel', z.undefined())],
  ['downloadRecordImportErrors', { ...read(one + '/errors'), response }],
]

function attachment(value: unknown) {
  if (!isBlob(value)) throw new Error('TRANSPORT_MEDIA')
  return value
}

export function connectImport(token: Token) {
  const request = createTransport(registry, token)
  return {
    downloadRecordImportTemplate: async (
      projectId: string,
      query: Required<Query<'downloadRecordImportTemplate'>>,
    ) => {
      const { value } = await request('downloadRecordImportTemplate', {
        params: { projectId },
        query,
      })
      return attachment(value)
    },
    createRecordImport: async (projectId: string, body: Upload) => {
      const { value } = await request('createRecordImport', {
        params: { projectId },
        body,
      })
      return session.parse(value)
    },
    updateRecordImportMapping: async (
      projectId: string,
      importId: string,
      body: Mapping,
    ) => {
      const { value } = await request('updateRecordImportMapping', {
        params: { projectId, importId },
        body,
      })
      return session.parse(value)
    },
    previewRecordImport: async (projectId: string, importId: string) => {
      const { value } = await request('previewRecordImport', {
        params: { projectId, importId },
      })
      return preview.parse(value)
    },
    applyRecordImport: async (
      projectId: string,
      importId: string,
      body: Body<'applyRecordImport'>,
      idempotencyKey: string,
    ) => {
      const { value } = await request('applyRecordImport', {
        params: { projectId, importId },
        body,
        idempotencyKey,
      })
      return session.parse(value)
    },
    getRecordImport: async (
      projectId: string,
      importId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('getRecordImport', {
        params: { projectId, importId },
        signal,
      })
      return session.parse(value)
    },
    cancelRecordImport: async (projectId: string, importId: string) => {
      const { value } = await request('cancelRecordImport', {
        params: { projectId, importId },
      })
      return session.parse(value)
    },
    downloadRecordImportErrors: async (projectId: string, importId: string) => {
      const { value } = await request('downloadRecordImportErrors', {
        params: { projectId, importId },
      })
      return attachment(value)
    },
  }
}
