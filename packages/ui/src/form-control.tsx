import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react'
import { cva } from 'class-variance-authority'

export function useRequestedFocus<T extends HTMLElement>(
  request: object | undefined,
) {
  const target = useRef<T>(null)
  useLayoutEffect(() => {
    if (request) target.current?.focus()
  }, [request])
  return target
}

export const FieldStatusContext = createContext<{
  invalid: boolean
  description: string | undefined
} | null>(null)

const area = 'px-3 py-2 text-body-lg wrap-anywhere whitespace-pre-wrap'
export const controlBox = cva(
  'w-full min-w-0 rounded-sm border border-input bg-card text-card-foreground placeholder:text-placeholder disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-invalid',
  {
    variants: {
      size: {
        sm: 'h-control-sm px-2 text-body',
        md: 'h-control-md px-3 text-body',
        lg: 'h-control-lg px-3',
        mirror: area,
        area: [area, 'h-full'],
      },
      trigger: {
        false: '',
        true: 'flex cursor-pointer items-center gap-2 text-left',
      },
    },
    defaultVariants: { size: 'md' },
  },
)
export function ErrorMessage({
  children,
  id,
}: {
  children: ReactNode
  id?: string
}) {
  return (
    <p id={id} className="font-medium text-destructive-text" role="alert">
      {children}
    </p>
  )
}

type Binding = {
  id: string
  labelId: string
  invalid: boolean
  description: string | undefined
}
function useBinding(errorId: string | undefined): Binding {
  const field = useContext(FieldStatusContext)
  return {
    id: useId(),
    labelId: useId(),
    invalid: errorId !== undefined || field?.invalid === true,
    description:
      [errorId, field?.description].filter(Boolean).join(' ') || undefined,
  }
}

export function FormControl({
  reserveError = false,
  label,
  labelHidden,
  error,
  children,
}: {
  reserveError?: boolean
  label: string
  labelHidden?: boolean | undefined
  error?: string | undefined
  children: (binding: Binding) => ReactNode
}) {
  const errorId = useId()
  const hasError = Boolean(error)
  const binding = useBinding(hasError ? errorId : undefined)
  return (
    <div
      className={
        reserveError
          ? 'relative grid min-w-0 gap-1'
          : 'relative grid min-w-0 gap-2'
      }
    >
      <label
        id={binding.labelId}
        htmlFor={binding.id}
        className={labelHidden === true ? 'sr-only' : 'font-medium'}
      >
        {label}
      </label>
      {children(binding)}
      {reserveError ? (
        <div className="h-5 text-caption whitespace-nowrap">
          {hasError && <ErrorMessage id={errorId}>{error}</ErrorMessage>}
        </div>
      ) : (
        hasError && <ErrorMessage id={errorId}>{error}</ErrorMessage>
      )}
    </div>
  )
}
