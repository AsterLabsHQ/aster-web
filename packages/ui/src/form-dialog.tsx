import { CircleCheck } from '@aster/ui/icons'
import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type SubmitEvent,
} from 'react'
import { ErrorMessage } from './controls'
import { DialogAction, DialogHeading, DialogLayer } from './dialog'
import { FormBusyContext } from './form-control'
import { Skeleton } from './skeleton'

// A step that is being sent keeps its dialog open.
function createHold() {
  let held = false
  return {
    isHeld: () => held,
    change: (next: boolean) => {
      held = next
    },
  }
}
const HoldContext = createContext<ReturnType<typeof createHold> | undefined>(
  undefined,
)

type Opened = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}

type StepsProps = Opened & {
  // It is gone, and the focus is back.
  readonly onClosed?: (() => void) | undefined
  // Holds the opener, or takes the focus itself when the opener is gone.
  readonly returnFocus?: RefObject<HTMLElement | null> | undefined
  // One `FormDialogStep`. Another one may take its place at any time.
  readonly children: ReactNode
}

type StepProps = Opened & {
  readonly title: string
  readonly description: string
  // The fields. The first one gets the focus.
  readonly children: ReactNode
  readonly submitLabel: string
  // Without it the form has one button, which closes it.
  readonly cancelLabel?: string | undefined
  readonly tone?: 'primary' | 'destructive' | undefined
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
}

export type FormDialogProps = StepProps & Omit<StepsProps, 'children'>

// A dialog that goes through steps with a state of their own. It opens once and closes
// once: the focus and the movement belong to the dialog, not to a step.
export function FormDialogSteps({
  open,
  onOpenChange,
  onClosed,
  returnFocus,
  children,
}: StepsProps) {
  const [hold] = useState(createHold)
  function change(next: boolean, details: BaseDialog.Root.ChangeEventDetails) {
    // A press beside it must not throw away what the person wrote.
    if (hold.isHeld() || details.reason === 'outside-press') details.cancel()
    else onOpenChange(next)
  }
  function settle(shown: boolean) {
    if (!shown) onClosed?.()
  }
  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={change}
      onOpenChangeComplete={settle}
    >
      <DialogLayer size="form" finalFocus={returnFocus}>
        <HoldContext value={hold}>{children}</HoldContext>
      </DialogLayer>
    </BaseDialog.Root>
  )
}

export function FormDialogStep({
  open,
  onOpenChange,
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
}: StepProps) {
  const cancel = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const busy = pending !== undefined
  const hold = useContext(HoldContext)
  useLayoutEffect(() => {
    hold?.change(busy)
    return () => {
      hold?.change(false)
    }
  }, [busy, hold])
  const said = busy || error !== undefined ? undefined : done
  function submit(event: SubmitEvent) {
    event.preventDefault()
    // A form in a portal belongs to the component that opened it.
    event.stopPropagation()
    // While it fades out it would still take a second Enter.
    if (open && !busy && !blocked) onSubmit()
  }
  return (
    <>
      <DialogHeading title={title} description={description} />
      <form
        aria-busy={busy}
        onSubmit={submit}
        className="flex min-h-0 flex-col gap-4"
      >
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
    </>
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

// A few fields that a step needs before it goes on.
export function FormDialog({
  open,
  onOpenChange,
  onClosed,
  returnFocus,
  children,
  title,
  description,
  submitLabel,
  cancelLabel,
  tone,
  onSubmit,
  beside,
  pending,
  blocked,
  error,
  done,
}: FormDialogProps) {
  return (
    <FormDialogSteps
      open={open}
      onOpenChange={onOpenChange}
      onClosed={onClosed}
      returnFocus={returnFocus}
    >
      <FormDialogStep
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        description={description}
        submitLabel={submitLabel}
        cancelLabel={cancelLabel}
        tone={tone}
        onSubmit={onSubmit}
        beside={beside}
        pending={pending}
        blocked={blocked}
        error={error}
        done={done}
      >
        {children}
      </FormDialogStep>
    </FormDialogSteps>
  )
}
