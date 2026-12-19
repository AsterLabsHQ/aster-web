import type { Combobox } from '@base-ui/react/combobox'
import { useState, type KeyboardEvent } from 'react'
import { isNativeComposing } from './grid-editor'

type InputKey = Parameters<NonNullable<Combobox.Input.Props['onKeyDown']>>[0]
type Filter = {
  query: string
  onQuery: (query: string) => void
  isImeKey: (event: KeyboardEvent<HTMLElement>) => boolean
  enterOnEmpty?: boolean
  onEditorKey?: (event: KeyboardEvent<HTMLElement>, handled: boolean) => void
}

export function keepOpen(
  _open: boolean,
  details: Combobox.Root.OpenChangeEventDetails,
) {
  details.cancel()
}

export function usePickerFilter(
  { query, onQuery, isImeKey, onEditorKey, enterOnEmpty = false }: Filter,
  searching: boolean,
  pickFirst: () => void,
) {
  const [composing, setComposing] = useState(false)
  const [highlight, setHighlight] = useState<string>()
  function input(next: string, details: Combobox.Root.ChangeEventDetails) {
    if (details.reason === 'input-change') onQuery(next)
  }
  function keyDown(event: InputKey) {
    const ime = composing || isNativeComposing(event) || isImeKey(event)
    const filtering = query.trim() !== ''
    const selecting =
      event.key === 'Enter' &&
      (enterOnEmpty || filtering || highlight !== undefined)
    if (onEditorKey || ime || selecting) event.stopPropagation()
    onEditorKey?.(event, ime || selecting)
    if (ime || event.defaultPrevented) {
      event.preventBaseUIHandler()
      return false
    }
    if (selecting && (searching || highlight === undefined)) {
      event.preventDefault()
      event.preventBaseUIHandler()
      if (!searching) pickFirst()
      return false
    }
    return true
  }
  function start() {
    setComposing(true)
  }
  function end() {
    setComposing(false)
  }
  return { start, end, keyDown, input, setHighlight }
}
