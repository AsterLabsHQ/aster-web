import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import {
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type SubmitEvent,
} from 'react'
import { DialogAction, DialogFrame, ErrorMessage } from './controls'
import { imeConfirmation, isNativeComposing } from './grid-editor'

export type FormDialogProps = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly title: string
  readonly description: string
  // The fields. The first one gets the focus.
  readonly children: ReactNode
  readonly submitLabel: string
  readonly cancelLabel: string
  readonly onSubmit: () => void
  // Says what goes on while the form is sent. It cannot be closed then.
  readonly pending?: string | undefined
  readonly error?: string | undefined
}

// A few fields that a step needs before it goes on.
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  submitLabel,
  cancelLabel,
  onSubmit,
  pending,
  error,
}: FormDialogProps) {
  const cancel = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const busy = pending !== undefined
  function change(next: boolean, details: BaseDialog.Root.ChangeEventDetails) {
    // A press beside it must not throw away what the person wrote.
    if (busy || details.reason === 'outside-press') details.cancel()
    else onOpenChange(next)
  }
  function submit(event: SubmitEvent) {
    event.preventDefault()
    // A form in a portal belongs to the component that opened it.
    event.stopPropagation()
    if (!busy) onSubmit()
  }
  function key(event: KeyboardEvent<HTMLFormElement>) {
    if (
      event.key === 'Enter' &&
      (isNativeComposing(event) || imeConfirmation(event))
    )
      event.preventDefault()
  }
  return (
    <BaseDialog.Root open={open} onOpenChange={change}>
      <DialogFrame title={title} description={description} size="form">
        <form
          noValidate
          onSubmit={submit}
          onKeyDown={key}
          className="flex min-h-0 flex-col gap-4"
        >
          <div
            data-aster-scroll=""
            // The space inside keeps the focus rings of the fields whole.
            className="-mx-4 flex min-h-0 flex-col gap-4 overflow-y-auto px-4 py-1"
          >
            {children}
          </div>
          {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
          <div className="flex shrink-0 justify-end gap-2">
            <DialogAction
              target={cancel}
              label={cancelLabel}
              disabled={busy}
              onClick={() => {
                onOpenChange(false)
              }}
            />
            <DialogAction
              submit
              target={confirm}
              variant="primary"
              label={submitLabel}
              disabled={busy}
              pending={pending}
            />
          </div>
        </form>
      </DialogFrame>
    </BaseDialog.Root>
  )
}
