import * as z from 'zod/mini'
import { readPart, type Bytes } from './bytes'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  moment,
  read,
  recordId,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import type { RecordParams } from './record-snapshot'

const size = z.int().check(z.positive())
const number = z.int().check(z.positive())
const upload: z.ZodMiniType<
  Pick<
    Schemas['FileUpload'],
    'id' | 'state' | 'sizeBytes' | 'partBytes' | 'missingParts'
  > & { parts?: { number: number; sizeBytes: number; etag: string }[] }
> = z.object({
  id: z.uuid(),
  state: z.enum([
    'opening',
    'uploading',
    'sealing',
    'verifying',
    'verified',
    'committed',
    'discarding',
    'discarded',
  ]),
  sizeBytes: size,
  partBytes: size,
  missingParts: z.exactOptional(z.array(number)),
  parts: z.exactOptional(
    z.array(z.object({ number, sizeBytes: size, etag: z.string() })),
  ),
})
export type Upload = z.output<typeof upload>

const signedRequest: z.ZodMiniType<
  Pick<Schemas['FileSignedRequest'], 'url' | 'headers'>
> = z.object({
  url: z.url({ protocol: /^https?$/ }),
  headers: z.exactOptional(z.record(z.string(), z.string())),
})
const signedParts = z.object({
  parts: z.array(z.object({ number, upload: signedRequest })),
})
const downloadable = z.object({
  download: signedRequest,
  preview: z.exactOptional(signedRequest),
})
const attachments = z.object({
  items: z.array(
    z.object({
      recordId,
      attachments: z.array(
        z.object({
          id: z.uuid(),
          fieldId: id,
          fileName: z.string(),
          sizeBytes: size,
          contentType: z.string(),
          uploadedAt: moment,
        }),
      ),
    }),
  ),
})

const newUpload: z.ZodMiniType<Body<'createFileUpload'>> = z.strictObject({
  fileName: z.string().check(z.minLength(1), z.maxLength(255)),
  sizeBytes: size,
})
const partsToSign: z.ZodMiniType<Body<'signFileUploadParts'>> = z.strictObject({
  parts: z
    .array(
      z.strictObject({
        number,
        sha256: z.string().check(z.regex(/^[0-9a-f]{64}$/)),
      }),
    )
    .check(z.minLength(1), z.maxLength(16)),
})
const manifest: z.ZodMiniType<Body<'completeFileUpload'>> = z.strictObject({
  parts: z
    .array(z.strictObject({ number, etag: z.string().check(z.minLength(1)) }))
    .check(z.minLength(1), z.maxLength(10_000)),
})
const requested: z.ZodMiniType<Body<'listRecordAttachments'>> = z.strictObject({
  recordIds: z.array(recordId).check(z.minLength(1), z.maxLength(100)),
})

const uploads = '/open/v1/projects/{projectId}/file-uploads'
const oneUpload = uploads + '/{uploadId}'
const accepted = { statuses: [202], timeoutMs: 30_000 }

const registry: Registry = [
  [
    'createFileUpload',
    { ...send('POST', uploads, newUpload), ...accepted, idempotency: true },
  ],
  // The server asks the storage which parts it has.
  ['getFileUpload', { ...read(oneUpload), timeoutMs: 45_000 }],
  [
    'signFileUploadParts',
    {
      ...send('POST', oneUpload + ':sign-parts', partsToSign),
      timeoutMs: 30_000,
    },
  ],
  [
    'completeFileUpload',
    {
      ...send('POST', oneUpload + ':complete', manifest),
      ...accepted,
      timeoutMs: 45_000,
    },
  ],
  ['cancelFileUpload', remove(oneUpload)],
  [
    'getWorkItemAttachmentDownload',
    read(
      '/open/v1/projects/{projectId}/records/{recordId}/attachments/{attachmentId}',
    ),
  ],
  [
    'listRecordAttachments',
    send(
      'POST',
      '/open/v1/projects/{projectId}/records:attachments',
      requested,
    ),
  ],
]

// The bytes of a file go straight to the storage, at an address that the server signed.
export function connectFiles(token: Token) {
  const request = createTransport(registry, token)
  return {
    openUpload: async (
      projectId: string,
      idempotencyKey: string,
      file: Bytes,
      signal: Cancellation,
    ) => {
      const { value } = await request('createFileUpload', {
        params: { projectId },
        idempotencyKey,
        body: { fileName: file.name, sizeBytes: file.size },
        signal,
      })
      return upload.parse(value)
    },
    readUpload: async (
      params: { projectId: string; uploadId: string },
      signal: Cancellation,
    ) => {
      const { value } = await request('getFileUpload', { params, signal })
      return upload.parse(value)
    },
    // Some parts of the file. `onProgress` tells how many of their bytes are out.
    sendParts: async (
      params: { projectId: string; uploadId: string },
      file: Bytes,
      {
        numbers,
        partBytes,
        signal,
        onProgress,
      }: {
        readonly numbers: readonly number[]
        readonly partBytes: number
        readonly signal: Cancellation
        readonly onProgress: (bytes: number) => void
      },
    ) => {
      const parts = await Promise.all(
        numbers.map((number) => readPart(file, number, partBytes)),
      )
      const { value } = await request('signFileUploadParts', {
        params,
        body: {
          parts: parts.map(({ number, sha256 }) => ({ number, sha256 })),
        },
        signal,
      })
      const targets = new Map(
        signedParts
          .parse(value)
          .parts.map((part) => [part.number, part.upload]),
      )
      const sent = new Map<number, number>()
      await Promise.all(
        parts.map(({ number, send: put }) => {
          const target = targets.get(number)
          if (!target) throw new Error('TRANSPORT_PART')
          return put(target, {
            signal,
            onProgress: (count) => {
              sent.set(number, count)
              onProgress([...sent.values()].reduce((sum, one) => sum + one, 0))
            },
          })
        }),
      )
    },
    completeUpload: async (
      params: { projectId: string; uploadId: string },
      parts: readonly { readonly number: number; readonly etag: string }[],
      signal: Cancellation,
    ) => {
      const { value } = await request('completeFileUpload', {
        params,
        body: { parts: parts.map(({ number, etag }) => ({ number, etag })) },
        signal,
      })
      return upload.parse(value)
    },
    cancelUpload: async (params: { projectId: string; uploadId: string }) => {
      await request('cancelFileUpload', { params })
    },
    // Good for one minute, so nobody keeps it.
    readDownload: async (
      { projectId, recordId }: RecordParams,
      attachmentId: string,
    ) => {
      const { value } = await request('getWorkItemAttachmentDownload', {
        params: { projectId, recordId, attachmentId },
      })
      const { download, preview } = downloadable.parse(value)
      return { url: download.url, previewUrl: preview?.url }
    },
    listAttachments: async (
      { projectId, recordId }: RecordParams,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordAttachments', {
        params: { projectId },
        body: { recordIds: [recordId] },
        signal,
      })
      return (
        attachments.parse(value).items.find((one) => one.recordId === recordId)
          ?.attachments ?? []
      )
    },
  }
}
export type Files = ReturnType<typeof connectFiles>
