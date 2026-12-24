import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'

// Brings the focus back to the button that opened an editor. The buttons below a refused
// text go away with a press too.
export function useEditFocus(
  editing: boolean,
  refused = false,
  // Another button takes the place of the first one, and the focus goes with it.
  button = '',
) {
  const action = useRef<HTMLButtonElement>(null)
  const [focused, setFocused] = useState(false)
  const [byKeyboard, setByKeyboard] = useState(false)
  const restore = useEffectEvent(() => {
    // Firefox shows no outline after a script moves the focus, unless it is asked to.
    if (focused)
      action.current?.focus({ preventScroll: true, focusVisible: byKeyboard })
  })
  useLayoutEffect(() => {
    if (!editing && !refused) restore()
  }, [editing, refused, button])
  return {
    action,
    focused,
    byKeyboard,
    // For the element around the button and the editor.
    enter: () => {
      setFocused(true)
    },
    leave: () => {
      setFocused(false)
    },
    pressKey: () => {
      setByKeyboard(true)
    },
    press: () => {
      setByKeyboard(false)
    },
  }
}
