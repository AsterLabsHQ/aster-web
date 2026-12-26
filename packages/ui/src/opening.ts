import { useState } from 'react'
import type { FormDialogProps } from './form-dialog'

export type ReturnFocus = FormDialogProps['returnFocus']

type Opening<Value> = {
  readonly value: Value
  readonly open: boolean
  // The button that opened the dialog, so that the focus goes back to it.
  readonly returnFocus: ReturnFocus
}

// A dialog that opens for one thing after another. Each opening has a number, which is the
// key of the dialog: it starts anew, also while the one before still fades out, and an
// answer that comes late closes only the dialog that asked.
export function useOpening<Value>() {
  const [{ number, opening }, setState] = useState<{
    readonly number: number
    readonly opening?: Opening<Value>
  }>({ number: 0 })
  function change(next: Opening<Value> | undefined) {
    setState((now) =>
      now.number === number ? { number, ...(next && { opening: next }) } : now,
    )
  }
  return {
    start: (value: Value, returnFocus: ReturnFocus) => {
      setState((now) => ({
        number: now.number + 1,
        opening: { value, open: true, returnFocus },
      }))
    },
    now: opening && {
      number,
      value: opening.value,
      open: opening.open,
      returnFocus: opening.returnFocus,
      onClose: () => {
        change({ ...opening, open: false })
      },
      // What it did can take away the button that opened it.
      closeTo: (returnFocus: ReturnFocus) => {
        change({ ...opening, open: false, returnFocus })
      },
      onClosed: () => {
        change(undefined)
      },
    },
  }
}
