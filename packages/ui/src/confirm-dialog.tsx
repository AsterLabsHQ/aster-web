import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useRef, type RefObject } from 'react'
import { ErrorMessage } from './controls'
import { DialogAction, DialogFrame } from './dialog'

export type ConfirmDialogProps = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly title: string
  readonly description: string
  readonly tone?: 'primary' | 'destructive'
  readonly confirmLabel: string
  readonly cancelLabel: string
  readonly onConfirm: () => void
  // It is gone, and the focus is back.
  readonly onClosed?: (() => void) | undefined
  readonly pending?: string | undefined
  readonly blocked?: boolean
  readonly error?: string | undefined
  readonly returnFocus?: RefObject<HTMLElement | null> | undefined
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  tone = 'primary',
  confirmLabel,
  cancelLabel,
  onConfirm,
  onClosed,
  pending,
  blocked = false,
  error,
  returnFocus,
}: ConfirmDialogProps) {
  const cancel = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const busy = pending !== undefined
  function change(next: boolean, details: AlertDialog.Root.ChangeEventDetails) {
    if (busy) details.cancel()
    else onOpenChange(next)
  }
  // While it fades out it would still take a second press.
  function close() {
    if (open) onOpenChange(false)
  }
  function accept() {
    if (open && !blocked && !busy) onConfirm()
  }
  function settle(shown: boolean) {
    if (!shown) onClosed?.()
  }
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={change}
      onOpenChangeComplete={settle}
    >
      <DialogFrame
        title={title}
        description={description}
        initialFocus={tone === 'destructive' ? cancel : confirm}
        finalFocus={returnFocus}
      >
        {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
        <output className="sr-only">{pending}</output>
        <div className="flex justify-end gap-2">
          <DialogAction
            target={cancel}
            label={cancelLabel}
            disabled={busy}
            onClick={close}
          />
          <DialogAction
            target={confirm}
            variant={tone}
            label={confirmLabel}
            disabled={busy || blocked}
            pending={pending}
            onClick={accept}
          />
        </div>
      </DialogFrame>
    </AlertDialog.Root>
  )
}
