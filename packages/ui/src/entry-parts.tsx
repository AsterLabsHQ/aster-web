import { Input as BaseInput } from '@base-ui/react/input'
import { useId, useState, type SubmitEvent, type ReactNode } from 'react'
import { Brand, SubmitButton } from './controls'
import { credentialBox, FormControl, useRequestedFocus } from './form-control'
import { Glyph } from './glyph'
import { IconButton } from './icon-button'

export type EntryPageProps = {
  title: string
  detail?: string | undefined
  children: ReactNode
  note?: string | undefined
}

// The page in front of the product: sign-in and invitations.
export function EntryPage({ title, detail, children, note }: EntryPageProps) {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4 text-foreground">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 text-card-foreground shadow-raised">
        <Brand />
        <h1 className="mt-5 text-title-lg wrap-anywhere">{title}</h1>
        {detail !== undefined && (
          <p className="mt-1 text-body-lg wrap-anywhere text-muted-foreground">
            {detail}
          </p>
        )}
        <div className="mt-6">{children}</div>
        {note !== undefined && (
          <p className="mt-5 text-body text-muted-foreground">{note}</p>
        )}
      </div>
    </main>
  )
}

export type EntryFormProps = {
  children: ReactNode
  error?: string | undefined
  submitLabel: string
  busyLabel?: string | undefined
  onSubmit: () => void
}

export function EntryForm({
  children,
  error,
  submitLabel,
  busyLabel,
  onSubmit,
}: EntryFormProps) {
  const busy = busyLabel !== undefined
  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (!busy) onSubmit()
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {error !== undefined && (
        <p
          role="alert"
          className="flex gap-2 rounded-sm bg-destructive-subtle px-3 py-2 text-body text-destructive-text"
        >
          <span className="flex h-5 shrink-0 items-center">
            <Glyph name="CircleAlert" size="sm" />
          </span>
          <span className="min-w-0 wrap-anywhere">{error}</span>
        </p>
      )}
      {children}
      <SubmitButton label={submitLabel} busyLabel={busyLabel} />
    </form>
  )
}

const kinds = {
  login: { name: 'username', complete: 'username' },
  password: { name: 'password', complete: 'current-password' },
  newPassword: { name: 'password', complete: 'new-password' },
} as const

export type CredentialFieldProps = {
  // Tells password managers what the field holds.
  kind: keyof typeof kinds
  label: string
  value: string
  onChange?: (value: string) => void
  hint?: string | undefined
  error?: string | undefined
  // A password has a button that shows its text.
  reveal?: { readonly show: string; readonly hide: string }
  focusRequest?: object | undefined
}

export function CredentialField({
  kind,
  label,
  value,
  onChange,
  hint,
  error,
  reveal,
  focusRequest,
}: CredentialFieldProps) {
  const target = useRequestedFocus<HTMLInputElement>(focusRequest)
  const hintId = useId()
  const [shown, setShown] = useState(false)
  const { name, complete } = kinds[kind]
  const secret = reveal !== undefined
  const fixed = onChange === undefined
  const hinted = hint !== undefined && error === undefined
  return (
    <FormControl label={label} error={error}>
      {({ id, invalid, description }) => (
        <>
          <div className="relative">
            <BaseInput
              ref={target}
              id={id}
              name={name}
              type={kind === 'login' || shown ? 'text' : 'password'}
              autoComplete={complete}
              autoCapitalize="none"
              spellCheck={false}
              value={value}
              readOnly={fixed}
              aria-readonly={fixed}
              onValueChange={onChange}
              aria-invalid={invalid}
              aria-describedby={
                [description, hinted ? hintId : undefined]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              className={credentialBox({ secret })}
            />
            {reveal && (
              <div className="absolute inset-y-0 right-1 flex items-center">
                <IconButton
                  icon={shown ? 'EyeOff' : 'Eye'}
                  label={shown ? reveal.hide : reveal.show}
                  onClick={() => {
                    setShown(!shown)
                  }}
                />
              </div>
            )}
          </div>
          {hinted && (
            <p id={hintId} className="text-caption text-muted-foreground">
              {hint}
            </p>
          )}
        </>
      )}
    </FormControl>
  )
}
