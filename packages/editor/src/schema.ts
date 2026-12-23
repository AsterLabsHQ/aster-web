import { linked, parse, write, type Block } from '@aster/markdown'
import {
  Extension,
  getSchema,
  Mark,
  Node,
  type AnyExtension,
  type Extensions,
} from '@tiptap/core'
import { Code } from '@tiptap/extension-code'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { StarterKit } from '@tiptap/starter-kit'
import { toDocument } from './document'
import { cellsOf, mentionedBy, wordsOf } from './dom'

// The feed decides which name and id make a mention.
function mentionOf(memberId: string, name: string) {
  const mention = { kind: 'mention', memberId, name } as const
  const [block] = parse(write([{ kind: 'paragraph', children: [mention] }]))
  return block?.kind === 'paragraph' && block.children[0]?.kind === 'mention'
}

// A pasted table keeps its cells apart. One column is not worth a table.
function tableOf(cells: readonly (readonly string[])[]): Block | undefined {
  const width = Math.max(0, ...cells.map((row) => row.length))
  if (width < 2) return undefined
  return {
    kind: 'table',
    align: Array.from({ length: width }, () => 'start' as const),
    rows: cells.map((row) =>
      Array.from({ length: width }, (_, index) => {
        const text = row.at(index) ?? ''
        return text === '' ? [] : [{ kind: 'text' as const, text }]
      }),
    ),
  }
}

// A table, a rule or HTML that an agent wrote. The editor shows it and can
// remove it, but not change it. A copy carries its Markdown.
export const Kept = Node.create({
  name: 'kept',
  group: 'block',
  atom: true,
  addAttributes: () => ({ block: { default: null, rendered: false } }),
  parseHTML: () => [
    {
      tag: '[data-kept]',
      priority: 60,
      getAttrs: (element) => {
        const [block, ...rest] = parse(wordsOf(element))
        if (!block || rest.length > 0) return false
        // Other pages can have the attribute too.
        const [node] = toDocument([block]).content ?? []
        return node?.type === 'kept' ? { block } : false
      },
    },
    {
      tag: 'table',
      getAttrs: (element) => {
        const block = tableOf(cellsOf(element))
        return block ? { block } : false
      },
    },
  ],
  renderHTML: ({ node }) => [
    'pre',
    { 'data-kept': '' },
    write([node.attrs.block as Block]),
  ],
  renderText: ({ node }) => write([node.attrs.block as Block]),
})

export const Mention = Node.create({
  name: 'mention',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,
  addAttributes: () => ({
    memberId: { default: '', rendered: false },
    name: { default: '', rendered: false },
  }),
  parseHTML: () => [
    {
      tag: '[data-mention]',
      getAttrs: (element) => {
        const id = mentionedBy(element)
        const name = wordsOf(element).replace(/^@/, '').trim()
        return mentionOf(id, name) ? { memberId: id, name } : false
      },
    },
  ],
  renderHTML: ({ node }) => [
    'span',
    { 'data-mention': String(node.attrs.memberId) },
    `@${String(node.attrs.name)}`,
  ],
  renderText: ({ node }) => `@${String(node.attrs.name)}`,
})

const heavy = /^(?:bold(?:er)?|[6-9]\d\d|1000)$/

// What Tiptap does by itself, but should not do here.
function adaptNode(one: Node, headings: boolean) {
  switch (one.name) {
    case 'heading':
      // A comment can only keep the headings that it has.
      return headings
        ? one
        : one.extend({
            addInputRules: () => [],
            addKeyboardShortcuts: () => ({}),
            parseHTML: () => [],
          })
    case 'paragraph':
      return one.extend({
        parseHTML: () => [
          { tag: '.sr-only', ignore: true, priority: 60 },
          { tag: 'p' },
          // A table with one column.
          { tag: 'tr' },
        ],
      })
    case 'orderedList':
      return one.extend({
        addAttributes: () => ({ start: { default: 1 } }),
        // It reads pasted text before the Markdown is read, also in code.
        addProseMirrorPlugins: () => [],
      })
    case 'codeBlock':
      // It makes a block of every word that is copied from an IDE.
      return one.extend({ addProseMirrorPlugins: () => [] })
    default:
      return one
  }
}

function adaptMark(one: Mark, headings: boolean) {
  switch (one.name) {
    case 'bold':
      return one.extend({
        // They would format `2 * 3 * 4`. See `typing.ts`.
        addInputRules: () => [],
        parseHTML() {
          const rules = this.parent?.() ?? []
          return [
            ...rules.filter(
              (rule) => !('style' in rule && rule.style === 'font-weight'),
            ),
            ...(headings ? [] : [{ tag: 'h1, h2, h3, h4, h5, h6' }]),
            // The names in a mention have 500.
            {
              style: 'font-weight',
              getAttrs: (weight) => (heavy.test(weight) ? null : false),
            },
          ]
        },
      })
    case 'italic':
    case 'strike':
      return one.extend({ addInputRules: () => [] })
    case 'link':
      // A pasted link brings its address and nothing else.
      return one.extend({
        addAttributes: () => ({ href: { default: null } }),
      })
    default:
      return one
  }
}

function adapt(one: AnyExtension, headings: boolean) {
  if (one instanceof Node) return adaptNode(one, headings)
  if (one instanceof Mark) return adaptMark(one, headings)
  if (!(one instanceof Extension) || one.name !== 'listKeymap') return one
  // After a list, `Tab` leaves the editor.
  return one.extend({
    addKeyboardShortcuts() {
      const keys = Object.entries(this.parent?.() ?? {})
      return Object.fromEntries(keys.filter(([name]) => name !== 'Tab'))
    },
  })
}

// `kept` and `mention` can bring their views with them.
export function nodes(
  kept: Node,
  mention: Node,
  // A person can write headings.
  headings: boolean,
): Extensions {
  const Kit = StarterKit.extend({
    addExtensions() {
      return (this.parent?.() ?? []).map((one) => adapt(one, headings))
    },
  })
  return [
    Kit.configure({
      code: false,
      horizontalRule: false,
      underline: false,
      link: {
        // `typing.ts` links the addresses that the feed links.
        autolink: false,
        linkOnPaste: false,
        openOnClick: false,
        HTMLAttributes: { target: null, rel: null },
        isAllowedUri: linked,
      },
    }),
    // In Markdown, code can be bold or a link.
    Code.extend({ excludes: '' }),
    TaskList,
    kept,
    mention,
  ]
}

export const schema = getSchema([
  ...nodes(Kept, Mention, true),
  TaskItem.configure({ nested: true }),
])
