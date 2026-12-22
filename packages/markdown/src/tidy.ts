import type { Inline } from './types'

type Mark = Extract<Inline, { kind: 'bold' | 'italic' | 'strike' }>
type Parent = Extract<Inline, { children: unknown }>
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
// twin, a line break is never part of a text or code and never at the edge of
// a mark, and nothing is empty.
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
  // A line break looks the same inside and outside, so it leaves the edges.
  function wrap(inline: Parent, children: readonly Inline[]) {
    const start = children.findIndex(({ kind }) => kind !== 'break')
    const end = children.findLastIndex(({ kind }) => kind !== 'break') + 1
    children.slice(0, Math.max(start, 0)).forEach(add)
    if (end > 0) add({ ...inline, children: children.slice(start, end) })
    children.slice(end).forEach(add)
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
      else wrap(inline, children)
    } else if (inline.kind === 'link')
      wrap(inline, tidy(inline.children, outer))
    else if (inline.kind !== 'code') add(inline)
    else if (inline.text !== '')
      add({ ...inline, text: inline.text.replaceAll('\n', ' ') })
  }
  return result
}
