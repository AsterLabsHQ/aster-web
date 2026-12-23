import { parse, write, type Block } from '@aster/markdown'
import type { JSONContent } from '@tiptap/core'
import { Slice, type Node, type Schema } from '@tiptap/pm/model'
import { fromDocument, toDocument } from './document'

export const maxBytes = 16_000
export const maxPeople = 20

// In UTF-8, as the server counts.
export function bytes(text: string) {
  let size = 0
  for (const sign of text) {
    const code = sign.codePointAt(0) ?? 0
    size += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
  }
  return size
}

export function textOf(doc: Node) {
  return write(fromDocument(doc.toJSON() as JSONContent))
}

// One empty paragraph. An empty list is not empty for the eye.
export function untouched(doc: Node) {
  const { firstChild, childCount } = doc
  return (
    childCount === 1 &&
    firstChild?.type.name === 'paragraph' &&
    firstChild.childCount === 0
  )
}

export function sendable(doc: Node) {
  let found = false
  doc.descendants((node) => {
    if (node.isText) found ||= (node.text ?? '').trim() !== ''
    else if (node.isAtom) found ||= node.type.name !== 'hardBreak'
    return !found
  })
  return found
}

export function peopleIn(doc: Node) {
  const ids = new Set<string>()
  doc.descendants((node) => {
    if (node.type.name === 'mention') ids.add(String(node.attrs.memberId))
  })
  return [...ids]
}

// Nobody can write a heading or a rule here, so a pasted one becomes text.
function pasted(block: Block): Block[] {
  if (block.kind === 'rule') return []
  if (block.kind !== 'heading') return [block]
  return [
    {
      kind: 'paragraph',
      children: [{ kind: 'bold', children: block.children }],
    },
  ]
}

export function pastedText(text: string, schema: Schema) {
  const document = toDocument(parse(text).flatMap(pasted))
  return Slice.maxOpen(schema.nodeFromJSON(document).content)
}
