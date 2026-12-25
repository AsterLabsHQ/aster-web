import {
  createContext,
  useImperativeHandle,
  type KeyboardEvent,
  type Ref,
} from 'react'
import { useListFocus } from './grid-focus'

export const laneFocus = createContext(false)

export type FocusRef = (focus: (() => void) | null) => void

export function useFocusPart(
  focusRef: FocusRef,
  returnRef: Ref<HTMLElement> | undefined,
) {
  const { node, attach } = useListFocus()
  useImperativeHandle<HTMLElement | null, HTMLElement | null>(
    returnRef,
    () => node,
    [node],
  )
  return (element: HTMLElement | null) => {
    if (returnRef) attach(element)
    focusRef(
      element
        ? () => {
            element.focus({ preventScroll: true })
          }
        : null,
    )
  }
}

export function buttonKey(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
}

export type BoardFocus = {
  active: boolean
  focusRef: FocusRef
  returnRef?: Ref<HTMLElement> | undefined
  onFocus: () => void
  onBlur: () => void
}
