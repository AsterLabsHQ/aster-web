import type { useQueue } from '@aster/platform'

// Reserve before queueing. A second activation must not run even if the first
// one failed by the time it reaches the front of the queue.
export function createSubmission() {
  let pending = false
  return (
    enqueue: ReturnType<typeof useQueue>,
    shown: () => boolean,
    send: () => Promise<string | undefined>,
  ) => {
    if (pending || !shown()) return
    pending = true
    return enqueue(async () => {
      if (!shown()) return
      const reason = await send()
      if (reason !== undefined) pending = false
      return reason
    })
  }
}
