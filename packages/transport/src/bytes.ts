import type { Cancellation } from './index'

// The storage gives up on an address after fifteen minutes.
const patience = 14 * 60_000

// What the caller chose. Nobody outside of this file reads its bytes.
export type Bytes = { readonly name: string; readonly size: number }

async function digest(bytes: Blob) {
  const sum = await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer())
  return Array.from(new Uint8Array(sum), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

// `fetch` cannot tell how much of a body is out, and people watch large files.
async function put(
  bytes: Blob,
  target: Target,
  { signal: caller, onProgress }: Options,
) {
  if (!(caller instanceof AbortSignal)) throw new Error('TRANSPORT_SIGNAL')
  const signal = AbortSignal.any([caller, AbortSignal.timeout(patience)])
  signal.throwIfAborted()
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest()
    function stop() {
      request.abort()
    }
    function fail() {
      signal.removeEventListener('abort', stop)
      reject(new Error('TRANSPORT_STORAGE'))
    }
    request.open('PUT', target.url)
    for (const [name, value] of Object.entries(target.headers ?? {}))
      request.setRequestHeader(name, value)
    request.upload.addEventListener('progress', ({ loaded }) => {
      onProgress(loaded)
    })
    request.addEventListener('load', () => {
      if (request.status !== 200) {
        fail()
        return
      }
      signal.removeEventListener('abort', stop)
      onProgress(bytes.size)
      resolve()
    })
    request.addEventListener('error', fail)
    request.addEventListener('abort', fail)
    signal.addEventListener('abort', stop, { once: true })
    request.send(bytes)
  })
}

export type Target = {
  readonly url: string
  readonly headers?: Readonly<Record<string, string>>
}
type Options = {
  readonly signal: Cancellation
  readonly onProgress: (sent: number) => void
}

// One part of a file, the first being number 1.
export async function readPart(file: Bytes, number: number, partBytes: number) {
  if (!(file instanceof Blob)) throw new Error('TRANSPORT_FILE')
  const bytes = file.slice((number - 1) * partBytes, number * partBytes)
  return {
    number,
    sha256: await digest(bytes),
    send: (target: Target, options: Options) => put(bytes, target, options),
  }
}
