// Counts code points of the text, the end excluded.
export type TextRange = { readonly start: number; readonly end: number }

// Cuts a text at the ranges to mark. They follow each other and do not overlap.
export function markedParts(text: string, ranges: readonly TextRange[]) {
  const letters = Array.from(text)
  const parts: { at: number; text: string; marked: boolean }[] = []
  function add(at: number, end: number, marked: boolean) {
    if (end > at)
      parts.push({ at, text: letters.slice(at, end).join(''), marked })
  }
  let done = 0
  for (const { start, end } of ranges) {
    const from = Math.max(done, start)
    const to = Math.min(end, letters.length)
    if (to <= from) continue
    add(done, from, false)
    add(from, to, true)
    done = to
  }
  add(done, letters.length, false)
  return parts
}
