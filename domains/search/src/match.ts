import type { Found } from './api'

// In code points, like the ranges of the server.
export function lengthOf(text: string) {
  return Array.from(text).length
}

// Where the match lies in the title as a person wrote it. The server compares a
// normalized copy, and its ranges only fit when that has the same length.
export function titleRanges({ title, match }: Found) {
  if (match?.place !== 'title') return []
  const plain = title.normalize('NFKC').toLowerCase()
  const at = plain.indexOf(match.text)
  if (at < 0 || lengthOf(plain) !== lengthOf(title)) return []
  const offset = lengthOf(plain.slice(0, at))
  return match.ranges.map(({ start, end }) => ({
    start: start + offset,
    end: end + offset,
  }))
}
