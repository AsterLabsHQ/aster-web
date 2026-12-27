import * as z from 'zod/mini'
import { distinct } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  fileSHA256,
  id,
  moment,
  read,
  recordId,
  send,
  signedAddress,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import { recordSet, type RecordSet } from './record-query'

const format = z.enum(['csv', 'xlsx'])
type Input = Required<
  Pick<Body<'createRecordExport'>, 'format' | 'importable' | 'columns'>
> &
  ({ query: RecordSet } | { recordIds: string[] })
const options = {
  columns: z
    .array(id)
    .check(z.minLength(1), z.maxLength(84), z.refine(distinct)),
  format,
  importable: z.boolean(),
}
const input: z.ZodMiniType<Input> = z.union([
  z.strictObject({ ...options, query: recordSet }),
  z.strictObject({
    ...options,
    recordIds: z
      .array(recordId)
      .check(z.minLength(1), z.maxLength(5000), z.refine(distinct)),
  }),
])
const count = z.int().check(z.nonnegative())
const size = z.int().check(z.positive())
const job: z.ZodMiniType<Schemas['RecordExport']> = z.strictObject({
  id: recordId,
  status: z.enum(['queued', 'running', 'ready', 'failed', 'canceled']),
  format,
  exportedRows: count,
  totalRows: z.exactOptional(count),
  sizeBytes: z.exactOptional(size),
  errorCode: z.exactOptional(z.string()),
  errorMessage: z.exactOptional(z.string()),
  createdAt: moment,
  finishedAt: z.exactOptional(moment),
  expiresAt: moment,
})
const list: z.ZodMiniType<Schemas['RecordExportList']> = z.strictObject({
  items: z.array(job).check(z.maxLength(20)),
})
const download: z.ZodMiniType<Schemas['RecordExportDownload']> = z.strictObject(
  {
    fileName: z.string(),
    sizeBytes: size,
    sha256: fileSHA256,
    download: z.strictObject({ ...signedAddress, expiresAt: moment }),
  },
)

const path = '/open/v1/projects/{projectId}/record-exports'
const one = path + '/{exportId}'
const registry: Registry = [
  ['createRecordExport', { ...send('POST', path, input), statuses: [202] }],
  ['listRecordExports', read(path)],
  ['getRecordExport', read(one)],
  ['cancelRecordExport', send('POST', one + ':cancel', z.undefined())],
  ['downloadRecordExport', send('POST', one + ':download', z.undefined())],
]

export function connectExport(token: Token) {
  const request = createTransport(registry, token)
  return {
    createRecordExport: async (projectId: string, body: Input) => {
      const { value } = await request('createRecordExport', {
        params: { projectId },
        body,
      })
      return job.parse(value)
    },
    listRecordExports: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('listRecordExports', {
        params: { projectId },
        signal,
      })
      return list.parse(value).items
    },
    getRecordExport: async (
      projectId: string,
      exportId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('getRecordExport', {
        params: { projectId, exportId },
        signal,
      })
      return job.parse(value)
    },
    cancelRecordExport: async (projectId: string, exportId: string) => {
      const { value } = await request('cancelRecordExport', {
        params: { projectId, exportId },
      })
      return job.parse(value)
    },
    downloadRecordExport: async (projectId: string, exportId: string) => {
      const { value } = await request('downloadRecordExport', {
        params: { projectId, exportId },
      })
      return download.parse(value)
    },
  }
}
