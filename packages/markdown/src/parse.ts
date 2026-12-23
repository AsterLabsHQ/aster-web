import { cjkFriendlyExtension } from 'micromark-extension-cjk-friendly'
import { gfmStrikethroughCjkFriendly } from 'micromark-extension-cjk-friendly-gfm-strikethrough'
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
// No name before the host: `https://bank.com@evil.com` would look like the bank.
const page = /^https?:\/\/[^\s/?#\\:@[\]]+(?::\d+)?(?:[/?#]|$)/i
// A mail address takes no header but the subject: `?bcc=` would hide there.
const mail =
  /^mailto:[^\s?#@,;%]+@[^\s?#@,;%]+(?:\?subject=(?:[^\s&#?;%]|%(?!0[ad]))*)?$/i
// Characters that nobody sees, or that turn the order of the text around.
const unseen = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/u
// The library overflows its stack somewhere above 1,000 levels. Two spaces of
// indent can stand for a level that an earlier line has opened.
const deepLine = /^(?: {2}| ?(?:>|(?:[-+*]|\d{1,9}[.)]) )){200}/m
const mdastExtensions = [gfmFromMarkdown()]
const syntax = gfm({ singleTilde: false })
const options = {
  extensions: [
    syntax,
    cjkFriendlyExtension(),
    gfmStrikethroughCjkFriendly({ singleTilde: false }),
  ],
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
function count(text: string) {
  const marks = /[*~\]]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu
  return text.match(marks)?.length ?? 0
}

function sum(numbers: readonly number[]) {
  return numbers.reduce((all, one) => all + one, 0)
}

function hostile(markdown: string) {
  function marks({ position }: Node) {
    return count(markdown.slice(position?.start.offset, position?.end.offset))
  }
  // Code and tables have many marks too, but no single text with many.
  function weight(node: Node): number {
    if (
      node.type === 'paragraph' ||
      node.type === 'heading' ||
      node.type === 'tableCell'
    ) {
      const code = node.children.filter(({ type }) => type === 'inlineCode')
      return (marks(node) - sum(code.map(marks))) ** 2
    }
    return 'children' in node ? sum(node.children.map(weight)) : 0
  }
  const most = maxMarks ** 2
  const parts = markdown.split(/\n[ \t]*\n/)
  return (
    deepLine.test(markdown.replaceAll('\t', '    ')) ||
    (sum(parts.map((part) => count(part) ** 2)) > most &&
      sum(fromMarkdown(markdown, withoutMarks).children.map(weight)) > most)
  )
}

// The library ends a bare web address only at a space, so Chinese text or signs
// right after it would become a part of the address. A character without width
// that counts as a space marks the end, and `reader` takes it away again.
const seam = '\uFEFF'
const bareAddress =
  /(?<![\w/<]|\]\(<?|\]: ?)((?:https?:\/\/|www\.)(?:(?!(?![\x21-\x7E])[\p{P}\p{S}]|[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}])[^\s<>\]\x60])+)(?=(?![\x21-\x7E])[\p{P}\p{S}]|[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}]|\x60|\](?:(?![\x21-\x7E])[\p{P}\p{S}]|[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}]))/giu

function plain(inlines: readonly Inline[]): string {
  return inlines
    .map((inline) => {
      if (inline.kind === 'text' || inline.kind === 'code') return inline.text
      if (inline.kind === 'mention') return inline.name
      return inline.kind === 'break' ? ' ' : plain(inline.children)
    })
    .join('')
}

// Whether the feed shows this address as a link.
export function linked(url: string) {
  return !unseen.test(url) && (page.test(url) || mail.test(url))
}

function reader(lines: string) {
  const seams = !lines.includes(seam)
  const markdown = seams ? lines.replace(bareAddress, '$1' + seam) : lines
  const root = fromMarkdown(markdown, options)
  function clean(text: string) {
    return seams ? text.replaceAll(seam, '') : text
  }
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
    const empty = tidy(label).every(({ kind }) => kind === 'break')
    if (
      place === 'text' &&
      memberId !== undefined &&
      name.trim() !== '' &&
      !unseen.test(name)
    )
      return [{ kind: 'mention', memberId, name }]
    if (linked(url) && place !== 'link' && depth < maxDepth)
      return [
        {
          kind: 'link',
          href: url,
          children: empty ? [{ kind: 'text', text: url }] : label,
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
      case 'link': {
        const [url = '', ...rest] = seams ? node.url.split(seam) : [node.url]
        if (rest.length === 0) return linkTo(url, node.children)
        // Beside some signs the library does not see the end of the address.
        const [, target = '', signs = ''] =
          /^(.*?)([!"&'),.:;?*_~\]}]*)$/.exec(url) ?? []
        const shown = plain(inlines(node.children, depth))
        const text = /^www/i.test(shown)
          ? target.slice('http://'.length)
          : target
        return [
          ...link(target, [{ kind: 'text', text }], place, depth),
          { kind: 'text', text: signs + rest.join('') },
        ]
      }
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
  return reader(lines)
}
