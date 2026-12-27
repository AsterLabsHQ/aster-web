import { useState } from 'react'

// What was read last for this subject, while it is read again. A select whose
// chosen option disappears for a moment would give up the choice.
export function useLast<Value extends object>(
  subject: string,
  value: Value | undefined,
) {
  const [last, setLast] = useState<{ subject: string; value: Value }>()
  if (value && (last?.value !== value || last.subject !== subject))
    setLast({ subject, value })
  return value ?? (last?.subject === subject ? last.value : undefined)
}
