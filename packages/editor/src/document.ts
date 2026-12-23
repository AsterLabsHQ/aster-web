import type { Block, Inline, ListItem } from '@aster/markdown'
import type { JSONContent } from '@tiptap/core'

type Mark = NonNullable<JSONContent['marks']>[number]

const marks = { bold: 'bold', italic: 'italic', strike: 'strike' } as const

function inlineNodes(
  inlines: readonly Inline[],
  outer: readonly Mark[] = [],
): JSONContent[] {
  return inlines.flatMap((inline): JSONContent[] => {
    const around = [...outer]
    switch (inline.kind) {
      case 'text':
        return [{ type: 'text', text: inline.text, marks: around }]
      case 'code':
        return [
          {
            type: 'text',
            text: inline.text,
            marks: [...outer, { type: 'code' }],
          },
        ]
      case 'break':
        return [{ type: 'hardBreak', marks: around }]
      case 'mention': {
        const { memberId, name } = inline
        return [{ type: 'mention', attrs: { memberId, name }, marks: around }]
      }
      case 'link': {
        const mark = { type: 'link', attrs: { href: inline.href } }
        return inlineNodes(inline.children, [...outer, mark])
      }
      case 'bold':
      case 'italic':
      case 'strike':
        return inlineNodes(inline.children, [...outer, { type: inline.kind }])
    }
  })
}

// Every item of the editor starts with a paragraph.
function itemNodes({ children }: ListItem): JSONContent[] {
  const nodes = children.map(blockNode)
  return nodes[0]?.type === 'paragraph'
    ? nodes
    : [{ type: 'paragraph' }, ...nodes]
}

function blockNode(block: Block): JSONContent {
  switch (block.kind) {
    case 'paragraph':
      return { type: 'paragraph', content: inlineNodes(block.children) }
    case 'quote':
      return { type: 'blockquote', content: block.children.map(blockNode) }
    case 'code':
      return {
        type: 'codeBlock',
        attrs: { language: block.language ?? null },
        content: block.text === '' ? [] : [{ type: 'text', text: block.text }],
      }
    case 'list': {
      const { items, start } = block
      const tasks = items.filter(({ checked }) => checked !== undefined).length
      if (tasks === 0)
        return {
          type: start === undefined ? 'bulletList' : 'orderedList',
          attrs: start === undefined ? {} : { start },
          content: items.map((item) => ({
            type: 'listItem',
            content: itemNodes(item),
          })),
        }
      if (tasks === items.length && start === undefined)
        return {
          type: 'taskList',
          content: items.map((item) => ({
            type: 'taskItem',
            attrs: { checked: item.checked === true },
            content: itemNodes(item),
          })),
        }
      return { type: 'kept', attrs: { block } }
    }
    case 'heading':
      return {
        type: 'heading',
        attrs: { level: block.level },
        content: inlineNodes(block.children),
      }
    case 'table':
    case 'rule':
    case 'source':
      return { type: 'kept', attrs: { block } }
  }
}

// What the editor cannot edit becomes one `kept` node that holds the block.
export function toDocument(blocks: readonly Block[]): JSONContent {
  const content = blocks.map(blockNode)
  return {
    type: 'doc',
    content: content.length > 0 ? content : [{ type: 'paragraph' }],
  }
}

function leaf(node: JSONContent): Inline[] {
  if (node.type === 'hardBreak') return [{ kind: 'break' }]
  if (node.type === 'mention') {
    const { memberId, name } = node.attrs as { memberId: string; name: string }
    return [{ kind: 'mention', memberId, name }]
  }
  const text = node.text ?? ''
  const code = node.marks?.some(({ type }) => type === 'code')
  return [{ kind: code === true ? 'code' : 'text', text }]
}

function same(one: Mark, other: Mark) {
  return one.type === other.type && one.attrs?.href === other.attrs?.href
}

// The editor keeps marks side by side. The mark that reaches furthest goes
// around the others, so the text needs the fewest signs.
function inlines(
  nodes: readonly JSONContent[],
  done: readonly Mark[] = [],
): Inline[] {
  const [first] = nodes
  if (!first) return []
  function left(node: JSONContent) {
    return (node.marks ?? []).filter(
      (mark) =>
        mark.type !== 'code' &&
        // A mention cannot be pressed.
        !(mark.type === 'link' && node.type === 'mention') &&
        !done.some((one) => same(one, mark)),
    )
  }
  function reach(mark: Mark) {
    const end = nodes.findIndex(
      (node) => !left(node).some((one) => same(one, mark)),
    )
    return end < 0 ? nodes.length : end
  }
  const [mark] = left(first).toSorted((one, other) => reach(other) - reach(one))
  if (!mark) return [...leaf(first), ...inlines(nodes.slice(1), done)]
  const end = reach(mark)
  const children = inlines(nodes.slice(0, end), [...done, mark])
  const rest = inlines(nodes.slice(end), done)
  if (mark.type === 'link')
    return [{ kind: 'link', href: String(mark.attrs?.href), children }, ...rest]
  return [{ kind: marks[mark.type as keyof typeof marks], children }, ...rest]
}

function blocks(nodes: readonly JSONContent[] = []): Block[] {
  return nodes.map((node): Block => {
    const { content } = node
    switch (node.type) {
      case 'blockquote':
        return { kind: 'quote', children: blocks(content) }
      case 'codeBlock': {
        const text = content?.map((one) => one.text).join('') ?? ''
        const language: unknown = node.attrs?.language
        return typeof language === 'string'
          ? { kind: 'code', language, text }
          : { kind: 'code', text }
      }
      case 'heading':
        return {
          kind: 'heading',
          level: Number(node.attrs?.level) as 1 | 2 | 3 | 4 | 5 | 6,
          children: inlines(content ?? []),
        }
      case 'orderedList':
        return {
          kind: 'list',
          start: Number(node.attrs?.start ?? 1),
          items: items(content),
        }
      case 'bulletList':
      case 'taskList':
        return { kind: 'list', items: items(content) }
      case 'kept':
        return node.attrs?.block as Block
      case undefined:
      default:
        return { kind: 'paragraph', children: inlines(content ?? []) }
    }
  })
}

function items(nodes: readonly JSONContent[] = []): ListItem[] {
  return nodes.map(({ type, attrs, content }) =>
    type === 'taskItem'
      ? { checked: attrs?.checked === true, children: blocks(content) }
      : { children: blocks(content) },
  )
}

export function fromDocument(document: JSONContent): readonly Block[] {
  return blocks(document.content)
}
