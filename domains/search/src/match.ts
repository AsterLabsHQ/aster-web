import type { Found } from './api'

// In code points, like the ranges of the server.
export function lengthOf(text: string) {
  return Array.from(text).length
}

// Where the match lies in the title as a person wrote it. The server compares a
// normalized copy, in which a letter can be longer or shorter, so each letter
// remembers where it comes from.
export function titleRanges({ title, match }: Found) {
  if (match?.place !== 'title' || match.text === '') return []
  const plain: { letter: string; start: number; end: number }[] = []
  let start = 0
  for (const { segment } of new Intl.Segmenter().segment(title)) {
    const end = start + lengthOf(segment)
    for (const letter of segment.normalize('NFKC').toLowerCase())
      plain.push({ letter, start, end })
    start = end
  }
  const text = plain.map(({ letter }) => letter).join('')
  const at = text.indexOf(match.text)
  if (at < 0) return []
  const offset = lengthOf(text.slice(0, at))
  return match.ranges.flatMap((range) => {
    const first = plain[offset + range.start]
    const last = plain[offset + range.end - 1]
    return first && last ? [{ start: first.start, end: last.end }] : []
  })
}
