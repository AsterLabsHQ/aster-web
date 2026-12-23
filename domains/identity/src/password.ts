export type PasswordFault = 'short' | 'long'

function byteLength(character: string) {
  const code = character.codePointAt(0) ?? 0
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
}

// The server takes at least ten characters and at most 256 bytes in UTF-8.
export function passwordFault(password: string): PasswordFault | undefined {
  const characters = Array.from(password)
  if (characters.length < 10) return 'short'
  const bytes = characters.reduce((sum, next) => sum + byteLength(next), 0)
  return bytes > 256 ? 'long' : undefined
}
