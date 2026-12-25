// The server refuses longer names.
export const longestName = 120

export function nameProblem(name: string) {
  const { length } = name.trim()
  return length === 0 ? 'missing' : length > longestName ? 'long' : undefined
}
