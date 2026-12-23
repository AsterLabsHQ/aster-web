import { Extension, InputRule, markInputRule } from '@tiptap/core'
import { Fragment, type MarkType } from '@tiptap/pm/model'
import {
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state'
import { addressAtEnd } from './address'

// Signs work after a space, an opening sign or Chinese text, and must touch the
// text between them. `2 * 3 * 4` stays as it is.
const bold =
  /(?<=^|[\s\p{Ps}\p{Pi}\p{Pd}…"'\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\u3000-\u303F\uFF00-\uFFEF])\*\*([^\s*](?:[^*]*[^\s*])?)\*\*$/u
const boldLine =
  /(?<=^|[\s\p{Ps}\p{Pi}\p{Pd}…"'])__([^\s_](?:[^_]*[^\s_])?)__$/u
const italic =
  /(?<=^|[\s\p{Ps}\p{Pi}\p{Pd}…"'\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\u3000-\u303F\uFF00-\uFFEF])\*([^\s*](?:[^*]*[^\s*])?)\*$/u
const italicLine =
  /(?<=^|[\s\p{Ps}\p{Pi}\p{Pd}…"'])_([^\s_](?:[^_]*[^\s_])?)_$/u
const strike =
  /(?<=^|[\s\p{Ps}\p{Pi}\p{Pd}…"'\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\u3000-\u303F\uFF00-\uFFEF])~~([^\s~](?:[^~]*[^\s~])?)~~$/u

// Not a new line: a rule that matches takes the key `Enter` away.
const ends =
  /[^\S\n]$|[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\u3000-\u303F\uFF00-\uFFEF]$/u

// Links the bare address right before the caret, for example before sending.
export function linkAddress(state: EditorState, tr: Transaction) {
  const { $from, empty } = state.selection
  const { parent, parentOffset, pos } = $from
  if (!empty || !parent.isTextblock || parent.type.spec.code === true) return
  const text = parent
    .textBetween(0, parentOffset, '', '\uFFFC')
    .replace(/\s$/, '')
  const found = addressAtEnd(text)
  const link = state.schema.marks.link
  if (!found || !link) return
  const start = pos - parentOffset
  const from = start + found.start
  const to = start + found.end
  const code = state.schema.marks.code
  if (state.doc.rangeHasMark(from, to, link)) return
  if (code && state.doc.rangeHasMark(from, to, code)) return
  tr.addMark(from, to, link.create({ href: found.href }))
}

type Range = {
  readonly from: number
  readonly to: number
  readonly checked: boolean
}

// Turns the item of a list into a task. The items around it stay as they are.
function makeTask({ schema }: EditorState, tr: Transaction, range: Range) {
  const { taskList, taskItem, bulletList, listItem } = schema.nodes
  const $from = tr.doc.resolve(range.from)
  const depth = $from.depth - 2
  if (depth < 1 || !taskList || !taskItem) return
  if ($from.node(depth).type !== bulletList) return
  if ($from.node(depth + 1).type !== listItem || $from.index(depth + 1) > 0)
    return
  const at = $from.before(depth)
  const index = $from.index(depth)
  tr.delete(range.from, range.to)
  const list = tr.doc.nodeAt(at)
  if (!list) return
  const { children } = list
  const item = children.at(index)
  if (!item) return
  const task = taskItem.create({ checked: range.checked }, item.content)
  const before = children.slice(0, index)
  const after = children.slice(index + 1)
  const parts = [
    ...(before.length > 0 ? [list.copy(Fragment.from(before))] : []),
    taskList.create(null, task),
    ...(after.length > 0 ? [list.copy(Fragment.from(after))] : []),
  ]
  tr.replaceWith(at, at + list.nodeSize, parts)
  const start = before.length > 0 ? at + (parts.at(0)?.nodeSize ?? 0) : at
  tr.setSelection(TextSelection.create(tr.doc, start + 3))
  if (tr.doc.resolve(start).nodeBefore?.type === taskList) tr.join(start)
}

export const Typing = Extension.create({
  name: 'typing',
  addInputRules() {
    const { marks } = this.editor.schema
    function rule(find: RegExp, type: MarkType | undefined) {
      return type ? [markInputRule({ find, type })] : []
    }
    return [
      ...rule(bold, marks.bold),
      ...rule(boldLine, marks.bold),
      ...rule(italic, marks.italic),
      ...rule(italicLine, marks.italic),
      ...rule(strike, marks.strike),
      new InputRule({
        find: /^\[([ xX]?)\]\s$/,
        handler: ({ state, range, match }) => {
          const checked = /x/i.test(match.at(1) ?? '')
          makeTask(state, state.tr, { ...range, checked })
        },
      }),
      new InputRule({
        find: (text) => {
          if (!ends.test(text)) return null
          return addressAtEnd(text.replace(/\s$/, ''))
            ? { index: 0, text: '' }
            : null
        },
        handler: ({ state }) => {
          linkAddress(state, state.tr)
        },
      }),
    ]
  },
})
