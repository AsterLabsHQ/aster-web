import { useState } from 'react'

// The key of a request that makes something new. The same content keeps its key, so
// another try after a failure never makes a second one.
export function useSendKey(newKey: () => string) {
  const [sent, setSent] = useState<{ content: string; key: string }>()
  return {
    keyFor: (item: unknown) => {
      const content = JSON.stringify(item)
      const key = sent?.content === content ? sent.key : newKey()
      setSent({ content, key })
      return key
    },
    // The next one is another one, also with the same content.
    forget: () => {
      setSent(undefined)
    },
  }
}
