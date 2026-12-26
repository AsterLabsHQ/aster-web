import type { Found } from './api'

// In code points, like the ranges of the server.
export function lengthOf(text: string) {
  return Array.from(text).length
}

// The excerpt can start partway through the title. Only whitespace changes
// length, so keep the original code point boundary after each single space.
export function titleRanges({ title, match }: Found) {
  if (
    match?.place !== 'title' ||
    match.text === '' ||
    match.ranges.length === 0
  )
    return []
  const boundaries = [0]
  let text = ''
  let position = 0
  for (const [part] of title.matchAll(/\s+|\S/gu)) {
    text += /\s/u.test(part) ? ' ' : part
    position += lengthOf(part)
    boundaries.push(position)
  }
  const at = text.indexOf(match.text)
  if (at < 0) return []
  const offset = lengthOf(text.slice(0, at))
  const length = lengthOf(match.text)
  return match.ranges.flatMap((range) => {
    if (range.start < 0 || range.end > length || range.start >= range.end)
      return []
    const start = boundaries[offset + range.start]
    const end = boundaries[offset + range.end]
    return start !== undefined && end !== undefined ? [{ start, end }] : []
  })
}
