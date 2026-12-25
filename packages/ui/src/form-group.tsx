import { useId, type ReactNode } from 'react'
import { ErrorMessage } from './controls'

// Controls of a form that belong together, such as the options of a field.
export function FormGroup({
  label,
  error,
  children,
}: {
  readonly label: string
  readonly error?: string | undefined
  readonly children: ReactNode
}) {
  const labelId = useId()
  const errorId = useId()
  return (
    <fieldset
      aria-labelledby={labelId}
      aria-describedby={error === undefined ? undefined : errorId}
      className="grid min-w-0 gap-2"
    >
      <span id={labelId} className="font-medium">
        {label}
      </span>
      {children}
      {error !== undefined && <ErrorMessage id={errorId}>{error}</ErrorMessage>}
    </fieldset>
  )
}
