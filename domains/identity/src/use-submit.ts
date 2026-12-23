import { useState } from 'react'

// Sends the form once and keeps the reason of a refusal. A request that rejects gave no
// usable answer.
export function useSubmit<Failure extends string>() {
  const [state, setState] = useState<{
    readonly busy: boolean
    readonly failure?: Failure | 'failed'
  }>({ busy: false })
  async function outcome(request: () => Promise<Failure | undefined>) {
    try {
      return await request()
    } catch {
      return 'failed'
    }
  }
  return {
    ...state,
    submit: async (request: () => Promise<Failure | undefined>) => {
      setState({ busy: true })
      const failure = await outcome(request)
      // After a success the caller leaves the page, so the form stays busy.
      if (failure !== undefined) setState({ busy: false, failure })
      return failure
    },
    clear: () => {
      setState({ busy: false })
    },
  }
}
