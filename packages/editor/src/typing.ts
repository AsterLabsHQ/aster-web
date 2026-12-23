import { Extension, InputRule, markInputRule } from '@tiptap/core'
import type { MarkType } from '@tiptap/pm/model'
import type { EditorState, Transaction } from '@tiptap/pm/state'
import { addressAtEnd } from './address'

// The signs of Tiptap format only after a space. Chinese text has none.
const bold =
  /(?<=[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\u3000-\u303F\uFF00-\uFFEF])\*\*([^\s*](?:[^*]*[^\s*])?)\*\*$/u
const italic =
  /(?<=[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\u3000-\u303F\uFF00-\uFFEF])\*([^\s*](?:[^*]*[^\s*])?)\*$/u
const strike =
  /(?<=[\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\u3000-\u303F\uFF00-\uFFEF])~~([^\s~](?:[^~]*[^\s~])?)~~$/u

const ends =
  /[\s\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\u3000-\u303F\uFF00-\uFFEF]$/u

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

export const Typing = Extension.create({
  name: 'typing',
  addInputRules() {
    const { marks } = this.editor.schema
    function rule(find: RegExp, type: MarkType | undefined) {
      return type ? [markInputRule({ find, type })] : []
    }
    return [
      ...rule(bold, marks.bold),
      ...rule(italic, marks.italic),
      ...rule(strike, marks.strike),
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
