import { useRef, type ReactNode, type SubmitEvent } from 'react'
import { Block } from './block'
import { ErrorMessage } from './controls'
import { DialogAction } from './dialog'
import { FormBusyContext } from './form-control'

export type BlockFormProps = {
  readonly title: string
  // Why it was not saved, or what to look at before the next try.
  readonly error?: string | undefined
  readonly children: ReactNode
  readonly submitLabel: string
  // There is nothing to save yet.
  readonly unchanged: boolean
  // Says what goes on while the form is sent.
  readonly pending?: string | undefined
  readonly onSubmit: () => void
}

// Fields that are saved together, in one block among others.
export function BlockForm({
  title,
  error,
  children,
  submitLabel,
  unchanged,
  pending,
  onSubmit,
}: BlockFormProps) {
  const button = useRef<HTMLButtonElement>(null)
  const busy = pending !== undefined
  const blocked = unchanged || busy
  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (!blocked) onSubmit()
  }
  return (
    <form onSubmit={submit}>
      <Block title={title}>
        <div className="flex flex-col gap-4">
          {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
          <FormBusyContext value={busy}>{children}</FormBusyContext>
          <output className="sr-only">{pending}</output>
          <div className="flex">
            <DialogAction
              submit
              target={button}
              variant="primary"
              label={submitLabel}
              disabled={blocked}
              pending={pending}
            />
          </div>
        </div>
      </Block>
    </form>
  )
}

export type PageFormProps = BlockFormProps & {
  // Additional blocks below the form in the same narrow column.
  readonly after?: ReactNode
}

// The same on a page of its own.
export function PageForm({
  title,
  error,
  children,
  submitLabel,
  unchanged,
  pending,
  onSubmit,
  after,
}: PageFormProps) {
  return (
    <div className="flex max-w-120 flex-col gap-4 p-4">
      <BlockForm
        title={title}
        error={error}
        submitLabel={submitLabel}
        unchanged={unchanged}
        pending={pending}
        onSubmit={onSubmit}
      >
        {children}
      </BlockForm>
      {after}
    </div>
  )
}
