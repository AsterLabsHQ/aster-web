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
const maxMarks = 400
const member =
  /^aster:member\/([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})$/
// A mail address takes no header but the subject: `?bcc=` would hide there.
const address =
  /^(?:https?:\/\/[^\s/?#\\]|mailto:[^\s?#@]+@[^\s?#@]+(?:\?subject=[^\s&]*)?$)/i
// Characters that nobody sees, or that turn the order of the text around.
const unseen = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/u
// The library overflows its stack somewhere above 1,000 levels.
const deepLine = /^(?:[ \t]*(?:>|(?:[-+*]|\d{1,9}[.)])[ \t])){200}/m
const mdastExtensions = [gfmFromMarkdown()]
const syntax = gfm({ singleTilde: false })
const options = {
  extensions: [syntax, cjkFriendlyExtension()],
  mdastExtensions,
}
const slow = [
  'attention',
  'strikethrough',
  'labelStartLink',
  'labelStartImage',
  'labelEnd',
  'protocolAutolink',
  'wwwAutolink',
  'gfmFootnoteCall',
  'gfmPotentialFootnoteCall',
]
const withoutMarks = {
  extensions: [syntax, { disable: { null: slow } }],
  mdastExtensions,
}

// The time of the library grows with the square of the marks in a text, and
// deep marks overflow the stack. No real comment comes near the limit.
function weight(text: string | undefined) {
  const marks = /[*~\]]|(?<![\da-z])_|_(?![\da-z])/gi
  return (text?.match(marks)?.length ?? 0) ** 2
}

function sum(weights: readonly number[]) {
  return weights.reduce((all, one) => all + one, 0)
}

function hostile(markdown: string) {
  // Code and tables have many marks too, but no single text with many.
  function heavy(node: Node): number {
    if (
      node.type === 'paragraph' ||
      node.type === 'heading' ||
      node.type === 'tableCell'
    ) {
      const { start, end } = node.position ?? {}
      return weight(markdown.slice(start?.offset, end?.offset))
    }
    return 'children' in node ? sum(node.children.map(heavy)) : 0
  }
  const most = maxMarks ** 2
  return (
    deepLine.test(markdown) ||
    (sum(markdown.split(/\n[ \t]*\n/).map(weight)) > most &&
      sum(fromMarkdown(markdown, withoutMarks).children.map(heavy)) > most)
  )
}

// The library ends a bare web address only at a space, so Chinese text right
// after it would become a part of the address. A character without width that
// counts as a space marks the end, and `clean` takes it away again.
const seam = '\uFEFF'
const bareAddress =
  /(?<![\w/]|\]\(<?|\]: ?)((?:https?:\/\/|www\.)[^\s<>\]\u2018-\u201D\u2026\u2E80-\uFFEF]+)([\u2018-\u201D\u2026\u2E80-\uFFEF])?/gi

function seamed(markdown: string) {
  return markdown.replace(
    bareAddress,
    (all, url: string, next: string | undefined) =>
      next === undefined ? all : url + seam + next,
  )
}

function clean(text: string) {
  return text.replaceAll(seam, '')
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

function linked(url: string) {
  return address.test(url) && !unseen.test(url)
}

function reader(markdown: string, root: Root) {
  const addresses = new Map<string, string>()
  const used = new Set<string>()
  function collect(nodes: readonly Node[]) {
    for (const node of nodes) {
      // A line of a log such as `[INFO]: ready` looks like a definition too.
      if (node.type === 'definition' && !addresses.has(node.identifier)) {
        const url = clean(node.url)
        if (member.test(url) || linked(url)) addresses.set(node.identifier, url)
      }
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
    return clean(markdown.slice(start.offset, end.offset))
      .replace(/\n[ \t>]*/g, (lead) => '\n' + lead.slice(start.column))
      .trimEnd()
  }

  function link(
    target: string,
    label: readonly Inline[],
    place: 'text' | 'link' | 'image',
    depth: number,
  ): readonly Inline[] {
    const url = clean(target)
    const memberId = member.exec(url)?.[1]
    const name = plain(label)
    if (place === 'text' && memberId !== undefined && name.trim() !== '')
      return [{ kind: 'mention', memberId, name }]
    if (linked(url) && place !== 'link' && depth < maxDepth)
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
    const place = inLink ? 'link' : 'text'
    function linkTo(url: string, children: readonly Phrasing[]) {
      return link(url, inlines(children, depth + 1, true), place, depth)
    }
    function image(url: string, alt: string | null | undefined) {
      const label: Inline = { kind: 'text', text: clean(alt ?? '') }
      return link(url, [label], inLink ? 'link' : 'image', depth)
    }
    switch (node.type) {
      case 'text':
      case 'html':
        return [{ kind: 'text', text: clean(node.value) }]
      case 'break':
        return [{ kind: 'break' }]
      case 'inlineCode':
        return [{ kind: 'code', text: clean(node.value) }]
      case 'strong':
        return marked('bold', node.children)
      case 'emphasis':
        return marked('italic', node.children)
      case 'delete':
        return marked('strike', node.children)
      case 'link':
        return linkTo(node.url, node.children)
      case 'image':
        return image(node.url, node.alt)
      case 'linkReference':
      case 'imageReference': {
        const url = addresses.get(node.identifier)
        if (url === undefined) return [{ kind: 'text', text: source(node) }]
        return node.type === 'linkReference'
          ? linkTo(url, node.children)
          : image(url, node.alt)
      }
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
      case 'heading': {
        const children = content(node.children, depth)
        if (children.length === 0) return []
        return node.type === 'paragraph'
          ? [{ kind: 'paragraph', children }]
          : [{ kind: 'heading', level: node.depth, children }]
      }
      case 'blockquote': {
        if (depth >= maxDepth) return [raw]
        const children = blocks(node.children, depth + 1)
        return children.length > 0 ? [{ kind: 'quote', children }] : []
      }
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
            ? { kind: 'code', language: node.lang, text: clean(node.value) }
            : { kind: 'code', text: clean(node.value) },
        ]
      case 'table': {
        const width = Math.max(...node.children.map((r) => r.children.length))
        return [
          {
            kind: 'table',
            align: Array.from({ length: width }, (_, index) => {
              const side = node.align?.at(index)
              if (side === 'center') return 'center'
              return side === 'right' ? 'end' : 'start'
            }),
            rows: node.children.map((row) =>
              Array.from({ length: width }, (_, index) =>
                content(row.children.at(index)?.children ?? [], depth),
              ),
            ),
          },
        ]
      }
      case 'thematicBreak':
        return [{ kind: 'rule' }]
      case 'definition':
        return used.has(node.identifier) && addresses.has(node.identifier)
          ? []
          : [raw]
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
  const lines = markdown.replace(/\r\n?/g, '\n')
  if (hostile(lines)) return [{ kind: 'source', text: lines }]
  const text = seamed(lines)
  return reader(text, fromMarkdown(text, options))
}
