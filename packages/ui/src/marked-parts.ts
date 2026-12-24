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
    add(done, start, false)
    add(Math.max(done, start), end, true)
    done = Math.max(done, end)
  }
  add(done, letters.length, false)
  return parts
}
