import type { Editor } from '@tiptap/core'
import { Fragment, type Node } from '@tiptap/pm/model'
import {
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state'
import type { ComposerFormatId, ComposerLabels } from './types'

export const formatIds = [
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
    [
      { id: 'bold', icon: 'Bold', label: labels.bold },
      { id: 'italic', icon: 'Italic', label: labels.italic },
      { id: 'strike', icon: 'Strikethrough', label: labels.strike },
      { id: 'code', icon: 'Code', label: labels.code },
      { id: 'link', icon: 'Link', label: labels.link },
    ],
    [
      { id: 'bulletList', icon: 'List', label: labels.bulletList },
      { id: 'orderedList', icon: 'ListOrdered', label: labels.orderedList },
      { id: 'taskList', icon: 'ListTodo', label: labels.taskList },
      { id: 'blockquote', icon: 'TextQuote', label: labels.blockquote },
      { id: 'codeBlock', icon: 'SquareCode', label: labels.codeBlock },
    ],
  ] as const
}

function leafText(node: Node) {
  return node.type.name === 'mention' ? `@${String(node.attrs.name)}` : '\n'
}

// All selected lines become one block of code, not one block for each line.
function toCode(state: EditorState, tr: Transaction) {
  const { $from, $to } = state.selection
  const range = $from.blockRange($to)
  const type = state.schema.nodes.codeBlock
  if (!range || !type) return false
  const { parent, startIndex, endIndex, start, end } = range
  if (!parent.canReplaceWith(startIndex, endIndex, type)) return false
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
  const paragraph = state.schema.nodes.paragraph
  const lineBreak = state.schema.nodes.hardBreak
  if (!paragraph || !lineBreak) return false
  const paragraphs = $from.parent.textContent
    .split(/\n{2,}/)
    .map((part) =>
      paragraph.create(
        null,
        Fragment.from(
          part
            .split('\n')
            .flatMap((line, index) => [
              ...(index > 0 ? [lineBreak.create()] : []),
              ...(line === '' ? [] : [state.schema.text(line)]),
            ]),
        ),
      ),
    )
  const start = $from.before()
  tr.replaceWith(start, $from.after(), paragraphs)
  const size = Fragment.from(paragraphs).size
  tr.setSelection(TextSelection.create(tr.doc, start + 1, start + size - 1))
  return true
}

export function applyFormat(
  editor: Editor,
  id: Exclude<ComposerFormatId, 'link'>,
) {
  const { commands } = editor
  switch (id) {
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
