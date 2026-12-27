import { useState } from 'react'

type Sent = { content: string; key: string }

export function sendKey(
  sent: Sent | undefined,
  item: unknown,
  newKey: () => string,
): Sent {
  const content = JSON.stringify(item)
  return sent?.content === content ? sent : { content, key: newKey() }
}

// The key of a request that makes something new. The same content keeps its key, so
// another try after a failure never makes a second one.
export function useSendKey(newKey: () => string) {
  const [sent, setSent] = useState<Sent>()
  return {
    keyFor: (item: unknown) => {
      const next = sendKey(sent, item, newKey)
      setSent(next)
      return next.key
    },
    // The next one is another one, also with the same content.
    forget: () => {
      setSent(undefined)
    },
  }
}
