import { useState } from 'react'

// `rejected`: the server did not accept the credentials. `limited`: too many attempts.
// `failed`: no usable answer.
export type EntryFailure = 'rejected' | 'limited' | 'failed'

export type EntryRequest = () => Promise<EntryFailure | undefined>

async function outcome(
  request: EntryRequest,
): Promise<EntryFailure | undefined> {
  try {
    return await request()
  } catch {
    return 'failed'
  }
}

export function useSubmit() {
  const [state, setState] = useState<'idle' | 'busy' | EntryFailure>('idle')
  async function submit(request: EntryRequest) {
    setState('busy')
    const failure = await outcome(request)
    // After a success the caller leaves the page, so the form stays busy.
    if (failure !== undefined) setState(failure)
    return failure
  }
  return {
    busy: state === 'busy',
    failure: state === 'idle' || state === 'busy' ? undefined : state,
    submit,
  }
}
