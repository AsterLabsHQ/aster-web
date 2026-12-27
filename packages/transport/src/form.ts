export function isBlob(value: unknown) {
  return value instanceof Blob
}

// A body with a file. The browser writes the header with the boundary itself. This stands
// apart, so nobody loads it before they send one.
export function encodeForm(input: unknown) {
  if (input === null || typeof input !== 'object' || Array.isArray(input))
    throw new Error('TRANSPORT_BODY')
  const entries = Object.entries(input)
  const payload = new FormData()
  for (const [name, value] of entries) {
    if (typeof value !== 'string' && !isBlob(value))
      throw new Error('TRANSPORT_BODY')
    payload.append(name, value)
  }
  return { payload, body: Object.fromEntries(entries) as unknown }
}
