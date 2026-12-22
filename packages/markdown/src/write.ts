import { toMarkdown } from 'mdast-util-to-markdown'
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

function phrasing(inlines: readonly Inline[]): Phrasing[] {
  return inlines.map((inline): Phrasing => {
    switch (inline.kind) {
      case 'text':
        return { type: 'text', value: inline.text }
      case 'break':
        return { type: 'break' }
      case 'code':
        return { type: 'inlineCode', value: inline.text }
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
  return line(inlines).map((node) =>
    node.type === 'break' ? ({ type: 'text', value: ' ' } as const) : node,
  )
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
      return { type: 'code', lang: block.language ?? null, value: block.text }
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
      return { type: 'html', value: block.text }
  }
}

function nodes(blocks: readonly Block[]) {
  return blocks
    .map(node)
    .filter(({ type, ...rest }) =>
      type === 'paragraph' && 'children' in rest
        ? rest.children.length > 0
        : true,
    )
}

// The library does not know the rule for Chinese text and writes the character
// after `**加粗。**` as a code. Most of these codes are not needed.
function readable(markdown: string) {
  const result = markdown.replace(
    /(?<!~~|\\)&#x([\dA-F]{4,5});(?!~~)/g,
    (code, hex: string) => {
      const point = Number.parseInt(hex, 16)
      return point < 0x2e80 ? code : String.fromCodePoint(point)
    },
  )
  if (result === markdown) return markdown
  const same = JSON.stringify(parse(result)) === JSON.stringify(parse(markdown))
  return same ? result : markdown
}

export function write(blocks: readonly Block[]): string {
  const root: Root = { type: 'root', children: nodes(blocks) }
  const extensions = [gfmToMarkdown({ tablePipeAlign: false })]
  return readable(
    toMarkdown(root, { extensions, bullet: '-', rule: '-' }).replace(/\n$/, ''),
  )
}
