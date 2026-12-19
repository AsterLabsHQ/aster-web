import type { ClipboardDocument, ClipboardInput } from './paste'

export function supported(version: number) {
  return version === 1
}

export type Job = {
  readonly protocolVersion: 1
  readonly jobId: number
  readonly scopeEpoch: number
  readonly viewGeneration: number
  readonly inputVersion: number
  readonly priority: 'interactive'
  readonly deadline: number
}
export type Message = Job &
  (
    | { readonly type: 'parse'; readonly input: ClipboardInput }
    | { readonly type: 'cancel' }
    | {
        readonly type: 'result'
        readonly document: ClipboardDocument | undefined
      }
  )
