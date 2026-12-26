// In UTF-8, as the server counts.
export function bytes(text: string) {
  let size = 0
  for (const sign of text) {
    const code = sign.codePointAt(0) ?? 0
    size += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
  }
  return size
}

export function isWebAddress(value: string) {
  return /^https?:\/\/[^\s/?#\\:@[\]]+(?::\d+)?(?:[/?#]\S*)?$/i.test(value)
}
