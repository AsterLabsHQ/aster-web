import { imeConfirmation, type ComposerAnchor } from '@aster/ui'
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
      const frame =
        view.dom.closest('[data-composer-scroll]')?.getBoundingClientRect() ??
        text
      const top = Math.min(Math.max(text.top, frame.top), frame.bottom)
      const bottom = Math.min(Math.max(text.bottom, frame.top), frame.bottom)
      return new DOMRect(text.left, top, text.width, bottom - top)
    },
  }
}

// A press can end anywhere on the page, or in the menu of the browser.
export function onRelease(view: EditorView, done: () => void) {
  const page = view.dom.ownerDocument
  page.addEventListener('mouseup', done)
  page.addEventListener('dragend', done)
  page.addEventListener('contextmenu', done)
  return () => {
    page.removeEventListener('mouseup', done)
    page.removeEventListener('dragend', done)
    page.removeEventListener('contextmenu', done)
  }
}

export function isMainPress(event: MouseEvent) {
  return event.button === 0
}

// The browser does nothing with it either.
export function refuse(event: Event) {
  event.preventDefault()
  return true
}

export type KeyPress = KeyboardEvent

export function readKey(event: KeyPress) {
  return {
    name: event.key,
    // A keyboard without Latin letters has K at the same place.
    linking: /^[a-z]$/i.test(event.key)
      ? event.key.toLowerCase() === 'k'
      : event.code === 'KeyK',
    control: event.ctrlKey || event.metaKey,
    alt: event.altKey,
    shift: event.shiftKey,
    // Safari ends the composition before it sends the key.
    composing: event.isComposing || imeConfirmation(event),
  }
}

// The drawer and the page around have keys of their own.
export function keepKey(event: KeyPress) {
  event.stopPropagation()
}

export function wordsOf(element: HTMLElement) {
  return element.textContent
}

export function cellsOf(table: HTMLElement) {
  if (table.querySelector('table')) return []
  return Array.from(table.querySelectorAll('tr'), (row) =>
    Array.from(row.querySelectorAll('td, th'), (cell) =>
      cell.textContent.replace(/\s+/g, ' ').trim(),
    ),
  )
}

export function bringsOnlyFiles({ dataTransfer }: DragEvent) {
  const types = dataTransfer?.types ?? []
  return (
    types.includes('Files') && !types.some((type) => type.startsWith('text/'))
  )
}

export type PasteEvent = ClipboardEvent
// A program can put a picture of a text beside the text, and people want the text.
export function pastedFiles({ clipboardData }: PasteEvent) {
  if (!clipboardData || clipboardData.types.includes('text/plain')) return []
  return Array.from(clipboardData.files)
}

export function mentionedBy(element: HTMLElement) {
  return element.getAttribute('data-mention') ?? ''
}
