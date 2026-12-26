import { useId, type ReactNode } from 'react'
import { ErrorMessage } from './controls'

// Controls of a form that belong together, such as the options of a field.
export function FormGroup({
  label,
  action,
  error,
  children,
}: {
  readonly label: string
  readonly action?: ReactNode
  readonly error?: string | undefined
  readonly children: ReactNode
}) {
  const labelId = useId()
  const errorId = useId()
  const title = (
    <span id={labelId} className="font-medium">
      {label}
    </span>
  )
  return (
    <fieldset
      aria-labelledby={labelId}
      aria-describedby={error === undefined ? undefined : errorId}
      className="grid min-w-0 gap-2"
    >
      {action === undefined ? (
        title
      ) : (
        <div className="flex min-w-0 items-center justify-between gap-2">
          {title}
          {action}
        </div>
      )}
      {children}
      {error !== undefined && <ErrorMessage id={errorId}>{error}</ErrorMessage>}
    </fieldset>
  )
}

// A field of a form that nobody can change in it.
export function FormValue({
  label,
  emptyText,
  children,
}: {
  readonly label: string
  readonly emptyText: string
  // `undefined` or `false`: there is no value.
  readonly children: ReactNode
}) {
  const empty = children === undefined || children === false
  return (
    <FormGroup label={label}>
      <div className="flex min-h-control-md min-w-0 items-center rounded-sm bg-sunken px-3 py-1 text-body wrap-anywhere text-card-foreground">
        {empty ? (
          <span className="text-placeholder">{emptyText}</span>
        ) : (
          children
        )}
      </div>
    </FormGroup>
  )
}
