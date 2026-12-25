export const maxNameLength = 120
const minLoginLength = 3
const maxLoginLength = 254

export type LoginFault = 'required' | 'short' | 'long' | 'start' | 'chars'
export type NameFault = 'required' | 'long'

export function normalizeLogin(raw: string): string {
  return raw.trim().toLowerCase()
}

export function loginFault(raw: string): LoginFault | undefined {
  const value = normalizeLogin(raw)
  if (value === '') return 'required'
  if (value.length < minLoginLength) return 'short'
  if (value.length > maxLoginLength) return 'long'
  if (!/^[a-z]/.test(value)) return 'start'
  if (!/^[a-z][a-z0-9._+-]*$/.test(value)) return 'chars'
  return undefined
}

export function nameFault(raw: string): NameFault | undefined {
  const value = raw.trim()
  if (value === '') return 'required'
  if (value.length > maxNameLength) return 'long'
  return undefined
}
