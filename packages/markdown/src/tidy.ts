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

// Takes line breaks, and spaces if asked, off one end and gives them back.
export function peel(list: Inline[], at: 0 | -1, spaces: boolean) {
  const space = at === 0 ? /^\s+/ : /\s+$/
  const peeled: Inline[] = []
  for (let end = list.at(at); end; end = list.at(at)) {
    if (end.kind === 'break') peeled.push(...list.splice(at, 1))
    else if (spaces && end.kind === 'text' && space.test(end.text)) {
      const text = end.text.replace(space, '')
      list.splice(at, 1, ...(text === '' ? [] : [{ ...end, text }]))
      peeled.push({ ...end, text: space.exec(end.text)?.[0] ?? '' })
    } else break
  }
  return at === 0 ? peeled : peeled.reverse()
}

// One shape for one look: a mark never stands inside itself or next to its
// twin, a line break is never part of a text or code, what nobody sees at the
// edge of a mark stands outside, and nothing is empty.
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
  function wrap(inline: Parent, inner: readonly Inline[]) {
    const children = [...inner]
    // A line through a space or below it can be seen.
    const spaces = inline.kind === 'bold' || inline.kind === 'italic'
    const before = peel(children, 0, spaces)
    const after = peel(children, -1, spaces)
    before.forEach(add)
    if (children.length > 0) add({ ...inline, children })
    after.forEach(add)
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
