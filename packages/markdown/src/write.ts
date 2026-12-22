import { toMarkdown, type Options } from 'mdast-util-to-markdown'
import { gfmToMarkdown } from 'mdast-util-gfm'
import { parse } from './parse'
import { tidy } from './tidy'
import type { Block, Inline, ListItem } from './types'

type Root = Extract<Parameters<typeof toMarkdown>[0], { type: 'root' }>
type Node = Root['children'][number]
type Phrasing = Extract<Node, { type: 'paragraph' }>['children'][number]
type Item = Extract<Node, { type: 'list' }>['children'][number]
type Quoted = Extract<Node, { type: 'blockquote' }>['children'][number]

const marks = { bold: 'strong', italic: 'emphasis', strike: 'delete' } as const
const sides = { start: null, center: 'center', end: 'right' } as const

// Marks a code such as `&#x4E2D;` that somebody typed into code or HTML, so
// `readable` leaves it alone.
const typed = '&\uE000#x'

function guarded(text: string) {
  return text.replaceAll('&#x', typed)
}

function phrasing(inlines: readonly Inline[]): Phrasing[] {
  return inlines.map((inline): Phrasing => {
    switch (inline.kind) {
      case 'text':
        return { type: 'text', value: inline.text }
      case 'break':
        return { type: 'break' }
      case 'code':
        return { type: 'inlineCode', value: guarded(inline.text) }
      case 'link':
        return {
          type: 'link',
          url: inline.href,
          children: phrasing(inline.children),
        }
      case 'mention':
        return {
          type: 'link',
          url: `aster:member/${inline.memberId}`,
          children: [{ type: 'text', value: inline.name }],
        }
      case 'bold':
      case 'italic':
      case 'strike':
        return {
          type: marks[inline.kind],
          children: phrasing(inline.children),
        }
    }
  })
}

// Markdown has no spaces and no line breaks at the ends of a paragraph.
function line(inlines: readonly Inline[]) {
  const result = [...tidy(inlines)]
  for (const [at, space] of [
    [0, /^\s+/],
    [-1, /\s+$/],
  ] as const) {
    for (let end = result.at(at); end; end = result.at(at)) {
      if (end.kind !== 'text' && end.kind !== 'break') break
      const text = end.kind === 'text' ? end.text.replace(space, '') : ''
      result.splice(at, 1, ...(text === '' ? [] : [{ ...end, text } as Inline]))
      if (text !== '') break
    }
  }
  return phrasing(result)
}

// A heading and a cell of a table have only one line.
function oneLine(inlines: readonly Inline[]) {
  function flat(list: readonly Inline[]): readonly Inline[] {
    return list.map((inline) => {
      if (inline.kind === 'break') return { kind: 'text', text: ' ' }
      return 'children' in inline
        ? { ...inline, children: flat(inline.children) }
        : inline
    })
  }
  return line(flat(tidy(inlines)))
}

// Without a blank line, a paragraph can swallow the start of what follows.
function tight(blocks: readonly Block[]) {
  return blocks.every(
    (block) =>
      block.kind === 'paragraph' ||
      (block.kind === 'list' &&
        block.items.every(({ children }) => children[0]?.kind === 'paragraph')),
  )
}

function item({ checked, children }: ListItem): Item {
  return {
    type: 'listItem',
    checked: checked ?? null,
    spread: !tight(children),
    children: nodes(children) as Quoted[],
  }
}

function node(block: Block): Node {
  switch (block.kind) {
    case 'paragraph':
      return { type: 'paragraph', children: line(block.children) }
    case 'heading':
      return {
        type: 'heading',
        depth: block.level,
        children: oneLine(block.children),
      }
    case 'quote':
      return {
        type: 'blockquote',
        children: nodes(block.children) as Quoted[],
      }
    case 'code':
      return {
        type: 'code',
        lang: block.language ?? null,
        value: guarded(block.text),
      }
    case 'list':
      return {
        type: 'list',
        ordered: block.start !== undefined,
        start: block.start ?? null,
        spread: false,
        children: block.items.map(item),
      }
    case 'table':
      return {
        type: 'table',
        align: block.align.map((side) => sides[side]),
        children: block.rows.map((row) => ({
          type: 'tableRow',
          children: row.map((cell) => ({
            type: 'tableCell',
            children: oneLine(cell),
          })),
        })),
      }
    case 'rule':
      return { type: 'thematicBreak' }
    case 'source':
      return { type: 'html', value: guarded(block.text) }
  }
}

// HTML such as `<!--` without its end would swallow the blocks after it.
function open(text: string) {
  const [first, next, ...more] = parse(text + '\n\nx')
  return !(
    first?.kind === 'source' &&
    next?.kind === 'paragraph' &&
    more.length === 0
  )
}

function nodes(blocks: readonly Block[]) {
  return blocks
    .map((block, index) =>
      block.kind === 'source' && index < blocks.length - 1 && open(block.text)
        ? node({ kind: 'code', text: block.text })
        : node(block),
    )
    .filter(
      (one) =>
        (one.type !== 'paragraph' &&
          one.type !== 'heading' &&
          one.type !== 'blockquote') ||
        one.children.length > 0,
    )
}

const handlers: Options['handlers'] = {
  // A line break is written as one. Only after another break or a space, where
  // it would mean something else, it needs the backslash.
  break: (_node, _parent, _state, { before }) =>
    /\s$/.test(before) ? '\\\n' : '\n',
  // The library may write the letter next to a mark as a code, and then the `_`
  // of `a_b` would be a mark too.
  text: (node: { readonly value: string }, _parent, state, info) => {
    let text = state.safe(node.value, info)
    if (/[*_~]$/.test(info.before))
      text = text.replace(/^([\p{L}\p{N}])_/u, '$1\\_')
    if (/^[*_~]/.test(info.after))
      text = text.replace(/(?<=[\p{L}\p{N}])_([\p{L}\p{N}])$/u, '\\_$1')
    return text
  },
  // The sign of a list must not be the sign of a rule in it.
  thematicBreak: (_node, parent) =>
    parent?.type === 'listItem' ? '***' : '---',
}

// The library does not know the rule for Chinese text and writes the character
// after `**加粗。**` as a code. Most of these codes are not needed.
function readable(markdown: string) {
  const result = markdown
    .replaceAll('&#x20;\n', ' \\\n')
    .replace(/(?<!~~|\\)&#x([\dA-F]{4,5});(?!~~)/g, (code, hex: string) => {
      const point = Number.parseInt(hex, 16)
      return point < 0x2e80 ? code : String.fromCodePoint(point)
    })
  if (result === markdown) return markdown
  const same = JSON.stringify(parse(result)) === JSON.stringify(parse(markdown))
  return same ? result : markdown
}

export function write(blocks: readonly Block[]): string {
  const root: Root = { type: 'root', children: nodes(blocks) }
  const extensions = [gfmToMarkdown({ tablePipeAlign: false })]
  const markdown = toMarkdown(root, {
    extensions,
    bullet: '-',
    bulletOther: '+',
    rule: '*',
    handlers,
  })
  return readable(markdown.replace(/\n$/, '')).replaceAll(typed, '&#x')
}
