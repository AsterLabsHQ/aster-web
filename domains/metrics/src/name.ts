export function nameIssue(value: string) {
  const name = value.trim()
  return !name ? 'required' : Array.from(name).length > 120 ? 'long' : undefined
}

export function joinNames(parts: readonly (string | undefined)[]) {
  return parts.filter(Boolean).join(' · ')
}
