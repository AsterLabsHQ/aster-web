import { getSchema, Node, type Extensions } from '@tiptap/core'
import { Code } from '@tiptap/extension-code'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { StarterKit } from '@tiptap/starter-kit'

// A table, a heading or HTML that an agent wrote. The editor shows it and can
// remove it, but not change it.
const Kept = Node.create({
  name: 'kept',
  group: 'block',
  atom: true,
  addAttributes: () => ({ block: { default: null, rendered: false } }),
  renderHTML: () => ['div'],
})

const Mention = Node.create({
  name: 'mention',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,
  addAttributes: () => ({
    memberId: { default: '', rendered: false },
    name: { default: '', rendered: false },
  }),
  renderHTML: ({ node }) => ['span', `@${String(node.attrs['name'])}`],
  renderText: ({ node }) => `@${String(node.attrs['name'])}`,
})

export const extensions: Extensions = [
  StarterKit.configure({
    code: false,
    heading: false,
    horizontalRule: false,
    underline: false,
  }),
  // In Markdown, code can be bold or a link.
  Code.extend({ excludes: '' }),
  TaskList,
  TaskItem.configure({ nested: true }),
  Kept,
  Mention,
]

export const schema = getSchema(extensions)
