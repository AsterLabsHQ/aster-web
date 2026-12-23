import { write, type Block } from '@aster/markdown'
import type { Editor } from '@tiptap/core'
import { Fragment, type Node } from '@tiptap/pm/model'
import {
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state'
import { paragraphs } from './content'
import type { ComposerFormatId, ComposerLabels } from './types'

export const formatIds = [
  'heading',
  'bold',
  'italic',
  'strike',
  'code',
  'link',
  'bulletList',
  'orderedList',
  'taskList',
  'blockquote',
  'codeBlock',
] as const

export function formatGroups(labels: ComposerLabels['format']) {
  return [
    {
      id: 'text',
      formats: [
        { id: 'bold', icon: 'Bold', label: labels.bold },
        { id: 'italic', icon: 'Italic', label: labels.italic },
        { id: 'strike', icon: 'Strikethrough', label: labels.strike },
        { id: 'code', icon: 'Code', label: labels.code },
        { id: 'link', icon: 'Link', label: labels.link },
      ],
    },
    {
      id: 'blocks',
      formats: [
        { id: 'heading', icon: 'Heading', label: labels.heading },
        { id: 'bulletList', icon: 'List', label: labels.bulletList },
        { id: 'orderedList', icon: 'ListOrdered', label: labels.orderedList },
        { id: 'taskList', icon: 'ListTodo', label: labels.taskList },
        { id: 'blockquote', icon: 'TextQuote', label: labels.blockquote },
        { id: 'codeBlock', icon: 'SquareCode', label: labels.codeBlock },
      ],
    },
  ] as const
}

function leafText(node: Node) {
  switch (node.type.name) {
    case 'mention':
      return `@${String(node.attrs.name)}`
    case 'kept':
      return write([node.attrs.block as Block])
    default:
      return '\n'
  }
}

// The first line of a list item cannot be code.
function codeRange({ selection, schema }: EditorState) {
  const { $from, $to } = selection
  const range = $from.blockRange($to)
  const type = schema.nodes.codeBlock
  if (!range || !type) return undefined
  const { parent, startIndex, endIndex, start, end } = range
  return parent.canReplaceWith(startIndex, endIndex, type)
    ? { type, start, end }
    : undefined
}

export function canBeCode(state: EditorState) {
  return codeRange(state) !== undefined
}

// All selected lines become one block of code, not one block for each line.
function toCode(state: EditorState, tr: Transaction) {
  const range = codeRange(state)
  if (!range) return false
  const { type, start, end } = range
  const text = state.doc.textBetween(start, end, '\n', leafText)
  tr.replaceWith(
    start,
    end,
    type.create(null, text === '' ? null : state.schema.text(text)),
  )
  tr.setSelection(
    TextSelection.create(tr.doc, start + 1, start + 1 + text.length),
  )
  return true
}

function toText(state: EditorState, tr: Transaction) {
  const { $from } = state.selection
  const lines = paragraphs($from.parent.textContent, state.schema)
  if (lines.length === 0) return false
  const start = $from.before()
  tr.replaceWith(start, $from.after(), lines)
  const size = Fragment.from(lines).size
  tr.setSelection(TextSelection.create(tr.doc, start + 1, start + size - 1))
  return true
}

export function applyFormat(
  editor: Editor,
  id: Exclude<ComposerFormatId, 'link'>,
) {
  const { commands } = editor
  switch (id) {
    // All levels look the same, so the button knows only one.
    case 'heading':
      return editor.isActive('heading')
        ? commands.setParagraph()
        : commands.setHeading({ level: 2 })
    case 'bold':
      return commands.toggleBold()
    case 'italic':
      return commands.toggleItalic()
    case 'strike':
      return commands.toggleStrike()
    case 'code':
      return commands.toggleCode()
    case 'bulletList':
      return commands.toggleBulletList()
    case 'orderedList':
      return commands.toggleOrderedList()
    case 'taskList':
      return commands.toggleTaskList()
    case 'blockquote':
      return commands.toggleBlockquote()
    case 'codeBlock':
      return commands.command(({ state, tr }) =>
        editor.isActive('codeBlock') ? toText(state, tr) : toCode(state, tr),
      )
  }
}
