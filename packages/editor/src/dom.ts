import type { ComposerAnchor } from '@aster/ui'
import { posToDOMRect } from '@tiptap/core'
import type { EditorView } from '@tiptap/pm/view'

// Everything in this package that touches the page itself.

// The place of a piece of text, but never outside of the visible part.
export function anchorAt(
  view: EditorView,
  from: number,
  to: number,
): ComposerAnchor {
  return {
    contextElement: view.dom,
    getBoundingClientRect() {
      const text = posToDOMRect(view, from, to)
      const frame = view.dom.parentElement?.getBoundingClientRect() ?? text
      const top = Math.min(Math.max(text.top, frame.top), frame.bottom)
      const bottom = Math.min(Math.max(text.bottom, frame.top), frame.bottom)
      return new DOMRect(text.left, top, text.width, bottom - top)
    },
  }
}

// A press can end anywhere on the page.
export function afterPress(view: EditorView, done: () => void) {
  view.dom.ownerDocument.addEventListener('mouseup', done, { once: true })
}

export type KeyPress = KeyboardEvent

export function readKey(event: KeyPress) {
  return {
    name: event.key,
    control: event.ctrlKey || event.metaKey,
    alt: event.altKey,
    shift: event.shiftKey,
    composing: event.isComposing,
  }
}

// The drawer and the page around have keys of their own.
export function keepKey(event: KeyPress) {
  event.stopPropagation()
}

export function wordsOf(element: HTMLElement) {
  return element.textContent
}

export function mentionedBy(element: HTMLElement) {
  return element.getAttribute('data-mention') ?? ''
}
