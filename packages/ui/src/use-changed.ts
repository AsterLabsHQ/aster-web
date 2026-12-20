import { useState } from 'react'

// Only replacements of the keyed child get a starting style.
export function useChanged(value: string) {
  const [initial, setInitial] = useState<string | null>(value)
  if (initial !== null && initial !== value) setInitial(null)
  return initial === null
}
