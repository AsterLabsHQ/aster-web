import type { FocusEvent, KeyboardEvent } from 'react'

export function imeConfirmation(event: { readonly keyCode: number }) {
  return event.keyCode === 229
}

export function isNativeComposing(event: KeyboardEvent<HTMLElement>): boolean {
  return event.nativeEvent.isComposing
}

export function selectEditorText(input: HTMLInputElement) {
  input.select()
}

export function stillFocused(element: HTMLElement) {
  return element.ownerDocument.activeElement === element
}

export function holdsFocus(element: HTMLElement) {
  return element.contains(element.ownerDocument.activeElement)
}

export function leftEditor({ currentTarget }: FocusEvent<HTMLInputElement>) {
  // Switching windows blurs the input without moving focus within its document.
  return !stillFocused(currentTarget)
}

// Something outside of the layer already has the focus.
export function focusedBeyond(layer: HTMLElement | null, page: HTMLElement) {
  return !stillFocused(page.ownerDocument.body) && !(layer && holdsFocus(layer))
}
