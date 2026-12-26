import type { Bytes } from './bytes'
import type { Files, Upload } from './files'
import { HttpError, type Cancellation } from './index'

// How many parts go out together. Each waits in memory while its sum is made.
const together = 3
const attempts = 3
const pauses = [300, 500, 1000, 2000]

type Options = {
  readonly projectId: string
  // The same key goes on with the upload that it started before.
  readonly key: string
  readonly signal: Cancellation
  // Whoever stops it later can tell the server.
  readonly onOpen: (id: string) => void
  // Fails as soon as somebody stops it.
  readonly wait: (ms: number) => Promise<void>
  // All bytes are out as soon as `sent` is the size of the file. The checks follow.
  readonly onProgress: (sent: number) => void
}

// The server gave the file up, for example because its bytes do not match.
export class UploadRefused extends Error {
  constructor() {
    super('UPLOAD_REFUSED')
  }
}

// Brings a file to the storage and waits until the server has checked it. The server
// knows which parts it has, so another try sends only the rest.
export async function sendFile(
  files: Pick<
    Files,
    'openUpload' | 'readUpload' | 'sendParts' | 'completeUpload'
  >,
  file: Bytes,
  { projectId, key, signal, wait, onOpen, onProgress }: Options,
) {
  const first = await files.openUpload(projectId, key, file, signal)
  const params = { projectId, uploadId: first.id }
  onOpen(first.id)

  async function settled(states: readonly Upload['state'][]) {
    for (let turn = 0; ; turn += 1) {
      const upload = await files.readUpload(params, signal)
      if (states.includes(upload.state)) return upload
      if (upload.state === 'discarding' || upload.state === 'discarded')
        throw new UploadRefused()
      await wait(pauses[Math.min(turn, pauses.length - 1)] ?? 0)
    }
  }
  async function send({ partBytes, parts = [], missingParts = [] }: Upload) {
    const before = parts.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0)
    onProgress(before)
    await files.sendParts(params, file, {
      numbers: missingParts.slice(0, together),
      partBytes,
      signal,
      onProgress: (sent) => {
        onProgress(before + sent)
      },
    })
  }

  let failures = 0
  for (;;) {
    const upload = await settled([
      'uploading',
      'sealing',
      'verifying',
      'verified',
      // The answer to an earlier use got lost.
      'committed',
    ])
    if (upload.state !== 'uploading') break
    const { missingParts = [], parts = [] } = upload
    if (missingParts.length === 0) {
      await files.completeUpload(params, parts, signal)
      break
    }
    try {
      await send(upload)
      failures = 0
    } catch (error) {
      failures += 1
      // The server has a reason, and the storage only a bad moment.
      if (signal.aborted || error instanceof HttpError || failures >= attempts)
        throw error
      await wait(failures * 1000)
    }
  }
  onProgress(file.size)
  await settled(['verified', 'committed'])
  return { id: first.id }
}
