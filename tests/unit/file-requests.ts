import type { Files } from '@aster/transport/files'
import { expect, vi } from 'vitest'
import { recordId } from '../browser/records'

export const uploadId = '7a1c5d2e-3f4b-4a6c-8d7e-9f0a1b2c3d4e'
const uploading = {
  id: uploadId,
  state: 'uploading',
  sizeBytes: 5,
  partBytes: 5,
  missingParts: [1],
  parts: [],
}
const attachment = {
  id: uploadId,
  fieldId: 'files',
  fileName: 'plan.csv',
  sizeBytes: 5,
  contentType: 'text/csv',
  uploadedAt: '2026-12-20T00:00:00Z',
}
const url = 'https://files.test/part'
const expiresAt = '2026-12-20T00:15:00Z'
const signed = { url, headers: { 'x-sum': 'abc' }, expiresAt }
const raw = { ...uploading, fileName: 'plan.csv', expiresAt }

export const fileAnswers: readonly (readonly [string, unknown])[] = [
  ['createFileUpload', raw],
  ['getFileUpload', raw],
  ['signFileUploadParts', { parts: [{ number: 1, upload: signed }] }],
  ['completeFileUpload', { ...raw, state: 'sealing' }],
  [
    'getWorkItemAttachmentDownload',
    { attachment, download: signed, preview: signed },
  ],
  [
    'listRecordAttachments',
    { items: [{ recordId, attachments: [attachment] }] },
  ],
]

type Sent = { url: string; headers: Record<string, string>; text: string }

// The storage is no part of the API, and the bytes go there without the session.
function storage() {
  const seen: Sent[] = []
  class Request extends EventTarget {
    status = 0
    upload = new EventTarget()
    #sent: Sent = { url: '', headers: {}, text: '' }
    open(method: string, address: string) {
      expect(method).toBe('PUT')
      this.#sent.url = address
    }
    setRequestHeader(name: string, value: string) {
      this.#sent.headers[name] = value
    }
    abort() {
      this.dispatchEvent(new Event('abort'))
    }
    send(bytes: Blob) {
      void bytes.text().then((text) => {
        seen.push({ ...this.#sent, text })
        this.status = 200
        this.dispatchEvent(new Event('load'))
      })
    }
  }
  vi.stubGlobal('XMLHttpRequest', Request)
  return seen
}

export async function callFiles(files: Files, signal: AbortSignal) {
  const seen = storage()
  const params = { projectId: 'apollo', uploadId }
  const place = { projectId: 'apollo', recordId }
  const file = new File(['a,b,c'], 'plan.csv')
  expect(await files.openUpload('apollo', 'file-key', file, signal)).toEqual(
    uploading,
  )
  expect(await files.readUpload(params, signal)).toEqual(uploading)
  const onProgress = vi.fn()
  const options = { numbers: [1], partBytes: 5, signal, onProgress }
  await files.sendParts(params, file, options)
  expect(seen).toEqual([{ url, headers: signed.headers, text: 'a,b,c' }])
  expect(onProgress).toHaveBeenLastCalledWith(5)
  await files.completeUpload(params, [{ number: 1, etag: 'e1' }], signal)
  await files.cancelUpload(params)
  expect(await files.readDownload(place, uploadId)).toEqual({
    url,
    previewUrl: url,
  })
  expect(await files.listAttachments(place, signal)).toEqual([attachment])
}
