import type { GridSearchSignal } from './types'
import { maxLength } from './worker/limits'
import type { ClipboardDocument, ClipboardInput } from './worker/paste'
import { supported, type Job, type Message } from './worker/protocol'

let sequence = 0

export async function parsePaste(
  input: ClipboardInput,
  signal: GridSearchSignal,
): Promise<ClipboardDocument | undefined> {
  if (signal.aborted) return
  const { json, text, html } = input
  const raw = json ?? text ?? html
  if (raw === undefined || raw.length > maxLength) return
  const selected =
    json !== undefined ? { json } : text !== undefined ? { text } : { html }
  // Each paste owns one worker. Termination also stops a parse already in progress.
  const worker = new Worker(new URL('./worker/entry.ts', import.meta.url), {
    type: 'module',
  })
  const job: Job = {
    protocolVersion: 1,
    jobId: ++sequence,
    scopeEpoch: 1,
    viewGeneration: 1,
    inputVersion: 1,
    priority: 'interactive',
    deadline: Date.now() + 30_000,
  }
  return new Promise((resolve) => {
    function finish(document?: ClipboardDocument) {
      signal.removeEventListener('abort', cancel)
      worker.terminate()
      resolve(document)
    }
    function cancel() {
      worker.postMessage({ ...job, type: 'cancel' } satisfies Message)
      finish()
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.addEventListener('error', () => {
      finish()
    })
    worker.addEventListener('messageerror', () => {
      finish()
    })
    worker.addEventListener('message', (event: MessageEvent<Message>) => {
      const data = event.data
      finish(
        supported(data.protocolVersion) &&
          data.jobId === job.jobId &&
          data.type === 'result' &&
          !signal.aborted &&
          Date.now() <= job.deadline
          ? data.document
          : undefined,
      )
    })
    try {
      worker.postMessage({
        ...job,
        type: 'parse',
        input: selected,
      } satisfies Message)
    } catch {
      finish()
    }
  })
}
