import { Button as BaseButton } from '@base-ui/react/button'
import { Input as BaseInput } from '@base-ui/react/input'
import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { cva } from 'class-variance-authority'
import {
  createContext,
  useContext,
  useId,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react'
import type { Density, Theme } from '@aster/tokens'

const PortalHost = createContext<RefObject<HTMLDivElement | null> | null>(null)
export function Brand() {
  return (
    <svg
      aria-hidden="true"
      data-testid="brand"
      className="size-(--row-h) rounded-lg bg-brand text-inverse"
      viewBox="0 0 40 40"
    >
      <path
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        d="M20 8v24M8 20h24M11.5 11.5l17 17m0-17-17 17"
      />
    </svg>
  )
}
export function Scope({
  density,
  theme,
  children,
}: {
  density: Density
  theme: Theme
  children: ReactNode
}) {
  const host = useRef<HTMLDivElement>(null)
  return (
    <div data-density={density} data-theme={theme}>
      <PortalHost.Provider value={host}>{children}</PortalHost.Provider>
      <div ref={host} data-overlay-host="" />
    </div>
  )
}

const button = cva(
  'h-(--row-h) cursor-pointer rounded-lg px-4 text-sm font-medium data-disabled:cursor-not-allowed data-disabled:opacity-60',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-inverse hover:bg-brand/90',
        secondary: 'border border-outline text-ink hover:bg-brand/10',
      },
    },
    defaultVariants: { variant: 'primary' },
  },
)

type ButtonProps = {
  children: ReactNode
  variant?: 'primary' | 'secondary'
  onClick?: () => void
  disabled?: boolean
  testId?: string
}
export function Button({
  children,
  variant = 'primary',
  disabled = false,
  onClick,
  testId,
}: ButtonProps) {
  return (
    <BaseButton
      type="button"
      className={button({ variant })}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
    >
      {children}
    </BaseButton>
  )
}

export function ErrorMessage({
  children,
  id,
}: {
  children: ReactNode
  id?: string
}) {
  return (
    <p id={id} className="font-medium text-danger" role="alert">
      {children}
    </p>
  )
}

export function Input({
  label,
  error,
  value,
  onChange,
}: {
  label: string
  error?: string
  value: string
  onChange: (value: string) => void
}) {
  const invalid = Boolean(error)
  const errorId = useId()
  const inputId = useId()
  return (
    <div className="grid gap-2">
      <label htmlFor={inputId} className="font-medium">
        {label}
      </label>
      <BaseInput
        id={inputId}
        value={value}
        onValueChange={onChange}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        className="h-(--row-h) rounded-lg border border-outline bg-surface px-3 aria-invalid:border-danger"
      />
      {invalid && <ErrorMessage id={errorId}>{error}</ErrorMessage>}
    </div>
  )
}

export function Dialog({
  trigger,
  title,
  description,
  close,
}: {
  trigger: string
  title: string
  description: string
  close: string
}) {
  const host = useContext(PortalHost)
  if (!host) throw new Error('UI_SCOPE_REQUIRED')
  return (
    <BaseDialog.Root>
      <BaseDialog.Trigger className={button({ variant: 'primary' })}>
        {trigger}
      </BaseDialog.Trigger>
      <BaseDialog.Portal container={host}>
        <BaseDialog.Backdrop className="fixed inset-0 bg-veil" />
        <BaseDialog.Popup className="fixed top-1/2 left-1/2 grid w-11/12 max-w-sm -translate-x-1/2 -translate-y-1/2 gap-4 rounded-2xl bg-surface p-6 text-ink shadow-lg">
          <Brand />
          <BaseDialog.Title className="text-xl font-semibold">
            {title}
          </BaseDialog.Title>
          <BaseDialog.Description className="text-secondary">
            {description}
          </BaseDialog.Description>
          <BaseDialog.Close className={button({ variant: 'secondary' })}>
            {close}
          </BaseDialog.Close>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
