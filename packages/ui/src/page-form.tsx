import { useRef, type ReactNode, type SubmitEvent } from 'react'
import { Block } from './block'
import { ErrorMessage } from './controls'
import { DialogAction } from './dialog'
import { FormBusyContext } from './form-control'

export type PageFormProps = {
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
  // Additional blocks below the form in the same narrow column.
  readonly after?: ReactNode
}

// Fields that stand on a page and are saved together.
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
  const button = useRef<HTMLButtonElement>(null)
  const busy = pending !== undefined
  const blocked = unchanged || busy
  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (!blocked) onSubmit()
  }
  return (
    <div className="flex max-w-120 flex-col gap-4 p-4">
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
      {after}
    </div>
  )
}
