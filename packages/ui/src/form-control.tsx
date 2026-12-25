import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react'
import { cva } from 'class-variance-authority'

export function useRequestedFocus<T extends HTMLElement>(
  request: object | undefined,
  // The one of the caller, who wants the element too.
  given?: RefObject<T | null>,
) {
  const own = useRef<T>(null)
  const target = given ?? own
  useLayoutEffect(() => {
    if (request) target.current?.focus()
  }, [request, target])
  return target
}

// A form is on its way. Its text fields keep the focus and take no changes.
export const FormBusyContext = createContext(false)

export const FieldStatusContext = createContext<{
  invalid: boolean
  description: string | undefined
} | null>(null)

const area = 'px-3 py-2 text-body-lg wrap-anywhere whitespace-pre-wrap'
const surface =
  'w-full min-w-0 rounded-sm border border-input bg-card text-card-foreground placeholder:text-placeholder disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-invalid'
export const controlBox = cva(surface, {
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
})
// A secret has a button at the end of its box.
export const credentialBox = cva(
  [surface, 'h-control-lg pl-3 aria-readonly:bg-sunken'],
  {
    variants: { secret: { true: 'pr-10', false: 'pr-3' } },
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
  // The form is on its way.
  busy: boolean
}
function useBinding(errorId: string | undefined): Binding {
  const field = useContext(FieldStatusContext)
  return {
    id: useId(),
    labelId: useId(),
    invalid: errorId !== undefined || field?.invalid === true,
    description:
      [errorId, field?.description].filter(Boolean).join(' ') || undefined,
    busy: useContext(FormBusyContext),
  }
}

export function FormControl({
  group,
  label,
  labelHidden,
  error,
  children,
}: {
  group?: boolean
  label: string
  labelHidden?: boolean | undefined
  error?: string | undefined
  children: (binding: Binding) => ReactNode
}) {
  const errorId = useId()
  const hasError = Boolean(error)
  const binding = useBinding(hasError ? errorId : undefined)
  return (
    <div className="relative grid min-w-0 gap-2">
      {group === true ? (
        <span
          id={binding.labelId}
          className={labelHidden === true ? 'sr-only' : 'font-medium'}
        >
          {label}
        </span>
      ) : (
        <label
          id={binding.labelId}
          htmlFor={binding.id}
          className={labelHidden === true ? 'sr-only' : 'font-medium'}
        >
          {label}
        </label>
      )}
      {children(binding)}
      {hasError && <ErrorMessage id={errorId}>{error}</ErrorMessage>}
    </div>
  )
}
