import type { Inline } from './types'

type Mark = Extract<Inline, { kind: 'bold' | 'italic' | 'strike' }>
type Kind = Inline['kind']

function isMark(inline: Inline): inline is Mark {
  const { kind } = inline
  return kind === 'bold' || kind === 'italic' || kind === 'strike'
}

function merged(last: Inline, next: Inline, outer: readonly Kind[]) {
  if (last.kind === 'text' && next.kind === 'text')
    return { ...last, text: last.text + next.text }
  if (last.kind === 'code' && next.kind === 'code')
    return { ...last, text: last.text + next.text }
  if (isMark(last) && isMark(next) && last.kind === next.kind) {
    const children = [...last.children, ...next.children]
    return { ...last, children: tidy(children, [...outer, last.kind]) }
  }
  return undefined
}

// One shape for one look: a mark never stands inside itself or next to its
// twin, a line break is never part of a text, and nothing is empty.
export function tidy(
  inlines: readonly Inline[],
  outer: readonly Kind[] = [],
): readonly Inline[] {
  const result: Inline[] = []
  function add(inline: Inline) {
    const last = result.at(-1)
    const both = last && merged(last, inline, outer)
    if (both) result.splice(-1, 1, both)
    else result.push(inline)
  }
  for (const inline of inlines) {
    if (inline.kind === 'text') {
      for (const [index, text] of inline.text.split('\n').entries()) {
        if (index > 0) add({ kind: 'break' })
        if (text !== '') add({ kind: 'text', text })
      }
    } else if (isMark(inline)) {
      const children = tidy(inline.children, [...outer, inline.kind])
      if (outer.includes(inline.kind)) children.forEach(add)
      else if (children.length > 0) add({ ...inline, children })
    } else if (inline.kind === 'link')
      add({ ...inline, children: tidy(inline.children, outer) })
    else if (inline.kind !== 'code' || inline.text !== '') add(inline)
  }
  return result
}
