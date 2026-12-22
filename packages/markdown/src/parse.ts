import { cjkFriendlyExtension } from 'micromark-extension-cjk-friendly'
import { gfm } from 'micromark-extension-gfm'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { tidy } from './tidy'
import type { Block, Inline, ListItem } from './types'

type Root = ReturnType<typeof fromMarkdown>
type Node = Root['children'][number]
type Phrasing = Extract<Node, { type: 'paragraph' }>['children'][number]
type Flow = Extract<Node, { type: 'blockquote' }>['children'][number]
type Mark = Extract<Inline, { kind: 'bold' | 'italic' | 'strike' }>['kind']

const maxDepth = 32
const maxMarks = 600
const member =
  /^aster:member\/([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})$/
const address = /^(?:https?:\/\/|mailto:)\S/i
// One level more than `maxDepth`.
const deepLine = /^(?:[ \t]*(?:>|(?:[-+*]|\d{1,9}[.)])[ \t])){33}/m
const options = {
  extensions: [gfm({ singleTilde: false }), cjkFriendlyExtension()],
  mdastExtensions: [gfmFromMarkdown()],
}

// The time of the library grows with the square of the marks in a paragraph,
// and deep quotes overflow its stack. No real comment comes near these limits.
function hostile(markdown: string) {
  return (
    deepLine.test(markdown) ||
    markdown
      .split(/\n[ \t]*\n/)
      .some(
        (part) => (part.match(/\*+|\b_+|_+\b|~+|\]/g)?.length ?? 0) > maxMarks,
      )
  )
}

function plain(inlines: readonly Inline[]): string {
  return inlines
    .map((inline) => {
      if (inline.kind === 'text' || inline.kind === 'code') return inline.text
      if (inline.kind === 'mention') return inline.name
      return inline.kind === 'break' ? ' ' : plain(inline.children)
    })
    .join('')
}

function reader(markdown: string, root: Root) {
  const addresses = new Map<string, string>()
  const used = new Set<string>()
  function collect(nodes: readonly Node[]) {
    for (const node of nodes) {
      if (node.type === 'definition' && !addresses.has(node.identifier))
        addresses.set(node.identifier, node.url)
      if (node.type === 'linkReference' || node.type === 'imageReference')
        used.add(node.identifier)
      if ('children' in node) collect(node.children)
    }
  }
  collect(root.children)

  function source({ position }: Node) {
    if (!position) return ''
    const { start, end } = position
    // The later lines still carry the marks of the quotes and lists around.
    return markdown
      .slice(start.offset, end.offset)
      .replace(/\n[ \t>]*/g, (lead) => '\n' + lead.slice(start.column))
      .trimEnd()
  }

  function link(
    url: string,
    label: readonly Inline[],
    inLink: boolean,
  ): readonly Inline[] {
    const memberId = member.exec(url)?.[1]
    const name = plain(label)
    if (memberId !== undefined && name !== '')
      return [{ kind: 'mention', memberId, name }]
    if (address.test(url) && !inLink)
      return [
        {
          kind: 'link',
          href: url,
          children: name === '' ? [{ kind: 'text', text: url }] : label,
        },
      ]
    if (name === '' || name === url) return [{ kind: 'text', text: url }]
    return [...label, { kind: 'text', text: ` (${url})` }]
  }

  function inline(
    node: Phrasing,
    depth: number,
    inLink: boolean,
  ): readonly Inline[] {
    function marked(
      kind: Mark,
      children: readonly Phrasing[],
    ): readonly Inline[] {
      const inner = inlines(children, depth + 1, inLink)
      return depth < maxDepth ? [{ kind, children: inner }] : inner
    }
    function image(url: string, alt: string | null | undefined) {
      return link(url, [{ kind: 'text', text: alt ?? '' }], inLink)
    }
    switch (node.type) {
      case 'text':
      case 'html':
        return [{ kind: 'text', text: node.value }]
      case 'break':
        return [{ kind: 'break' }]
      case 'inlineCode':
        return [{ kind: 'code', text: node.value }]
      case 'strong':
        return marked('bold', node.children)
      case 'emphasis':
        return marked('italic', node.children)
      case 'delete':
        return marked('strike', node.children)
      case 'link':
        return link(node.url, inlines(node.children, depth + 1, true), inLink)
      case 'linkReference':
        return link(
          addresses.get(node.identifier) ?? '',
          inlines(node.children, depth + 1, true),
          inLink,
        )
      case 'image':
        return image(node.url, node.alt)
      case 'imageReference':
        return image(addresses.get(node.identifier) ?? '', node.alt)
      case 'footnoteReference':
        return [{ kind: 'text', text: source(node) }]
    }
  }

  function inlines(
    nodes: readonly Phrasing[],
    depth: number,
    inLink = false,
  ): readonly Inline[] {
    return nodes.flatMap((node) => inline(node, depth, inLink))
  }

  function content(nodes: readonly Phrasing[], depth: number) {
    return tidy(inlines(nodes, depth))
  }

  function block(node: Flow, depth: number): readonly Block[] {
    const raw: Block = { kind: 'source', text: source(node) }
    switch (node.type) {
      case 'paragraph':
        return [{ kind: 'paragraph', children: content(node.children, depth) }]
      case 'heading':
        return [
          {
            kind: 'heading',
            level: node.depth,
            children: content(node.children, depth),
          },
        ]
      case 'blockquote':
        if (depth >= maxDepth) return [raw]
        return [{ kind: 'quote', children: blocks(node.children, depth + 1) }]
      case 'list': {
        if (depth >= maxDepth) return [raw]
        const items = node.children.map((item): ListItem => {
          const children = blocks(item.children, depth + 1)
          return typeof item.checked === 'boolean'
            ? { checked: item.checked, children }
            : { children }
        })
        return [
          node.ordered === true
            ? { kind: 'list', start: node.start ?? 1, items }
            : { kind: 'list', items },
        ]
      }
      case 'code':
        return [
          typeof node.lang === 'string'
            ? { kind: 'code', language: node.lang, text: node.value }
            : { kind: 'code', text: node.value },
        ]
      case 'table':
        return [
          {
            kind: 'table',
            align: (node.align ?? []).map((side) =>
              side === 'center' ? 'center' : side === 'right' ? 'end' : 'start',
            ),
            rows: node.children.map((row) =>
              row.children.map((cell) => content(cell.children, depth)),
            ),
          },
        ]
      case 'thematicBreak':
        return [{ kind: 'rule' }]
      case 'definition':
        return used.has(node.identifier) ? [] : [raw]
      case 'footnoteDefinition':
      case 'html':
        return [raw]
    }
  }

  function blocks(nodes: readonly Flow[], depth: number): readonly Block[] {
    return nodes.flatMap((node) => block(node, depth))
  }
  return blocks(root.children as Flow[], 0)
}

export function parse(markdown: string): readonly Block[] {
  if (hostile(markdown)) return [{ kind: 'source', text: markdown }]
  return reader(markdown, fromMarkdown(markdown, options))
}
