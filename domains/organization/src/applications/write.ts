import { useOnScreen, useQueue } from '@aster/platform'
import { useState } from 'react'
import type { ApplicationRefusal } from './data/api'

export function useWrite<Value extends object | undefined>() {
  const here = useOnScreen()
  const enqueue = useQueue()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ApplicationRefusal>()
  function submit(
    send: () => Promise<Value | ApplicationRefusal>,
    done: (value: Value) => void,
  ) {
    if (pending) return
    setPending(true)
    setError(undefined)
    void enqueue(async () => {
      if (!here()) return
      const result = await send()
      if (!here()) return
      setPending(false)
      if (typeof result === 'string') setError(result)
      else done(result)
    })
  }
  return {
    pending,
    error,
    submit,
    clear: () => {
      setError(undefined)
    },
  }
}
