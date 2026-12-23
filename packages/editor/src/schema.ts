import { linked, parse, write, type Block } from '@aster/markdown'
import { getSchema, Node, type Extensions } from '@tiptap/core'
import { Code } from '@tiptap/extension-code'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { StarterKit } from '@tiptap/starter-kit'
import { mentionedBy, wordsOf } from './dom'

const memberId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/

// A table, a heading or HTML that an agent wrote. The editor shows it and can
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
        return block && rest.length === 0 ? { block } : false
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
        return memberId.test(id) && name !== '' ? { memberId: id, name } : false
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

// `kept` and `mention` can bring their views with them.
export function nodes(kept: Node, mention: Node): Extensions {
  return [
    StarterKit.configure({
      code: false,
      heading: false,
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
  ...nodes(Kept, Mention),
  TaskItem.configure({ nested: true }),
])
