import { CircleCheck } from '@aster/ui/icons'
import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { useRef, type ReactNode, type RefObject, type SubmitEvent } from 'react'
import { ErrorMessage } from './controls'
import { DialogAction, DialogFrame } from './dialog'
import { FormBusyContext } from './form-control'
import { Skeleton } from './skeleton'

export type FormDialogProps = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  // It is gone, and the focus is back.
  readonly onClosed?: (() => void) | undefined
  readonly title: string
  readonly description: string
  // The fields. The first one gets the focus.
  readonly children: ReactNode
  readonly submitLabel: string
  // Without it the form has one button, which closes it.
  readonly cancelLabel?: string | undefined
  readonly tone?: 'primary' | 'destructive'
  readonly onSubmit: () => void
  // Says what goes on while the form is sent. It cannot be closed then.
  readonly pending?: string | undefined
  // Stands beside the buttons, such as a checkbox about what happens afterwards.
  readonly beside?: ReactNode
  // The form cannot go yet, such as while its fields load. It can still be closed.
  readonly blocked?: boolean | undefined
  readonly error?: string | undefined
  // What came of the last form, in a dialog that stays for the next one.
  readonly done?: string | undefined
  // Holds the opener, or takes the focus itself when the opener is gone.
  readonly returnFocus?: RefObject<HTMLElement | null> | undefined
}

// A few fields that a step needs before it goes on.
export function FormDialog({
  open,
  onOpenChange,
  onClosed,
  title,
  description,
  children,
  submitLabel,
  cancelLabel,
  tone = 'primary',
  onSubmit,
  beside,
  pending,
  blocked = false,
  error,
  done,
  returnFocus,
}: FormDialogProps) {
  const cancel = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const busy = pending !== undefined
  const said = busy || error !== undefined ? undefined : done
  function change(next: boolean, details: BaseDialog.Root.ChangeEventDetails) {
    // A press beside it must not throw away what the person wrote.
    if (busy || details.reason === 'outside-press') details.cancel()
    else onOpenChange(next)
  }
  function settle(shown: boolean) {
    if (!shown) onClosed?.()
  }
  function submit(event: SubmitEvent) {
    event.preventDefault()
    // A form in a portal belongs to the component that opened it.
    event.stopPropagation()
    // While it fades out it would still take a second Enter.
    if (open && !busy && !blocked) onSubmit()
  }
  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={change}
      onOpenChangeComplete={settle}
    >
      <DialogFrame
        title={title}
        description={description}
        size="form"
        finalFocus={returnFocus}
      >
        <form onSubmit={submit} className="flex min-h-0 flex-col gap-4">
          <div
            data-aster-scroll=""
            // The space inside keeps the focus rings of the fields whole. Each row is as
            // high as its content: what does not fit scrolls, and nothing gets smaller.
            className="-mx-4 grid min-h-0 auto-rows-max grid-cols-1 gap-4 overflow-y-auto px-4 py-1"
          >
            <FormBusyContext value={busy}>{children}</FormBusyContext>
          </div>
          {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
          <output
            className={
              said === undefined
                ? 'sr-only'
                : 'flex items-start gap-2 text-body text-foreground'
            }
          >
            {said === undefined ? (
              pending
            ) : (
              <>
                <span className="text-success-text">
                  <CircleCheck />
                </span>
                {said}
              </>
            )}
          </output>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            {beside !== undefined && <div className="flex grow">{beside}</div>}
            {cancelLabel !== undefined && (
              <DialogAction
                target={cancel}
                label={cancelLabel}
                disabled={busy}
                onClick={() => {
                  onOpenChange(false)
                }}
              />
            )}
            <DialogAction
              submit
              target={confirm}
              variant={tone}
              label={submitLabel}
              disabled={busy || blocked}
              pending={pending}
            />
          </div>
        </form>
      </DialogFrame>
    </BaseDialog.Root>
  )
}

function SkeletonField() {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex w-24">
        <Skeleton shape="text" size="xs" />
      </div>
      <Skeleton shape="block" size="md" />
    </div>
  )
}

// Stands where the fields of a form will be.
export function FormSkeleton({
  label,
  single = false,
}: {
  label: string
  single?: boolean
}) {
  return (
    <>
      <output className="sr-only">{label}</output>
      <div aria-hidden="true" className="flex flex-col gap-4">
        <SkeletonField />
        {!single && (
          <>
            <SkeletonField />
            <SkeletonField />
          </>
        )}
      </div>
    </>
  )
}
