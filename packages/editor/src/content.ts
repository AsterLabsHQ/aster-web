import { parse, write, type Block, type Inline } from '@aster/markdown'
import type { JSONContent } from '@tiptap/core'
import {
  Fragment,
  Slice,
  type Mark,
  type Node,
  type Schema,
} from '@tiptap/pm/model'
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

type Names = ReadonlyMap<string, string>

// People see the name of the member, so the text gets that name too.
function named(node: JSONContent, names: Names): JSONContent {
  if (node.type === 'mention') {
    const name = names.get(String(node.attrs?.memberId))
    return name === undefined
      ? node
      : { ...node, attrs: { ...node.attrs, name } }
  }
  if (!node.content) return node
  return { ...node, content: node.content.map((one) => named(one, names)) }
}

export function written(document: JSONContent, names: Names) {
  return write(fromDocument(named(document, names)))
}

export function textOf(doc: Node, names: Names = new Map()) {
  return written(doc.toJSON() as JSONContent, names)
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

function inInlines(list: readonly Inline[]): string[] {
  return list.flatMap((one) => {
    if (one.kind === 'mention') return [one.memberId]
    return 'children' in one ? inInlines(one.children) : []
  })
}

function inBlock(block: Block): string[] {
  switch (block.kind) {
    case 'paragraph':
    case 'heading':
      return inInlines(block.children)
    case 'quote':
      return block.children.flatMap(inBlock)
    case 'list':
      return block.items.flatMap(({ children }) => children.flatMap(inBlock))
    case 'table':
      return block.rows.flat().flatMap(inInlines)
    case 'code':
    case 'rule':
    case 'source':
      return []
  }
}

export function peopleIn(doc: Node) {
  const ids = new Set<string>()
  doc.descendants((node) => {
    if (node.type.name === 'mention') ids.add(String(node.attrs.memberId))
    if (node.type.name === 'kept')
      for (const id of inBlock(node.attrs.block as Block)) ids.add(id)
  })
  return [...ids]
}

// Nobody can write a heading or a rule here, so a pasted one becomes text.
function pasted(block: Block): Block[] {
  switch (block.kind) {
    case 'rule':
      return []
    case 'heading':
      return [
        {
          kind: 'paragraph',
          children: [{ kind: 'bold', children: block.children }],
        },
      ]
    case 'quote': {
      const children = block.children.flatMap(pasted)
      return children.length > 0 ? [{ ...block, children }] : []
    }
    case 'list':
      return [
        {
          ...block,
          items: block.items.map((item) => ({
            ...item,
            children: item.children.flatMap(pasted),
          })),
        },
      ]
    case 'paragraph':
    case 'code':
    case 'table':
    case 'source':
      return [block]
  }
}

export function pastedText(text: string, schema: Schema) {
  const document = toDocument(parse(text).flatMap(pasted))
  return Slice.maxOpen(schema.nodeFromJSON(document).content)
}

// Lines and paragraphs, and every sign as it is.
export function paragraphs(
  text: string,
  schema: Schema,
  marks?: readonly Mark[],
) {
  const { paragraph, hardBreak } = schema.nodes
  if (!paragraph || !hardBreak) return []
  return text.split(/\n{2,}/).map((part) =>
    paragraph.create(
      null,
      part
        .split('\n')
        .flatMap((line, index) => [
          ...(index > 0 ? [hardBreak.create()] : []),
          ...(line === '' ? [] : [schema.text(line, marks)]),
        ]),
    ),
  )
}

export function plainText(
  text: string,
  schema: Schema,
  marks: readonly Mark[],
) {
  const lines = text.replace(/\r\n?/g, '\n')
  return Slice.maxOpen(Fragment.from(paragraphs(lines, schema, marks)))
}
