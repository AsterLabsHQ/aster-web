import { Button as BaseButton } from '@base-ui/react/button'
import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { cva } from 'class-variance-authority'
import { useContext, useRef, type ReactNode, type RefObject } from 'react'
import { Brand, button } from './controls'
import { isThere } from './input-focus'
import { PageContext } from './page-context'
import { OverlayHost, useScope } from './scope'
import { DialogScrim } from './scrim'
import { SpinnerArc } from './spinner'

const popup = cva(
  'fixed top-1/2 left-1/2 w-11/12 -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-popover-foreground shadow-floating transition-[opacity,scale] duration-slow ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100',
  {
    variants: {
      size: {
        question: 'grid max-h-11/12 max-w-sm',
        form: 'flex max-h-11/12 max-w-md flex-col',
      },
    },
  },
)

type LayerProps = {
  readonly size?: 'question' | 'form' | undefined
  readonly children: ReactNode
  readonly initialFocus?: RefObject<HTMLElement | null> | undefined
  readonly finalFocus?: RefObject<HTMLElement | null> | undefined
}

// Where a dialog stands. It stays while what it says and asks changes.
export function DialogLayer({
  children,
  size = 'question',
  initialFocus,
  finalFocus,
}: LayerProps) {
  const { host } = useScope()
  const layer = useRef<HTMLDivElement>(null)
  const page = useContext(PageContext)
  function returnTo() {
    const target = finalFocus?.current
    if (target && isThere(target)) return target
    // What the dialog did took away the button that opened it. Left to itself, the dialog
    // would look for a control in the page.
    page?.current?.focus()
    return page === undefined
  }
  return (
    <BaseDialog.Portal
      ref={layer}
      container={host}
      className="relative z-dialog"
    >
      <DialogScrim />
      <BaseDialog.Popup
        initialFocus={initialFocus}
        finalFocus={finalFocus && returnTo}
        className={popup({ size })}
      >
        <OverlayHost host={layer}>{children}</OverlayHost>
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  )
}

export function DialogAction({
  target,
  variant = 'secondary',
  label,
  disabled,
  pending,
  submit = false,
  onClick,
}: {
  target: RefObject<HTMLButtonElement | null>
  variant?: 'secondary' | 'primary' | 'destructive'
  label: string
  disabled: boolean
  pending?: string | undefined
  // Sends the form that it stands in.
  submit?: boolean
  onClick?: () => void
}) {
  return (
    <BaseButton
      ref={target}
      type={submit ? 'submit' : 'button'}
      disabled={disabled}
      focusableWhenDisabled
      aria-busy={pending !== undefined || undefined}
      aria-label={pending}
      className={button({ variant, size: 'md' })}
      onClick={onClick}
    >
      <span
        className={pending === undefined ? 'truncate' : 'invisible truncate'}
      >
        {label}
      </span>
      {pending !== undefined && (
        <span className="absolute">
          <SpinnerArc size="sm" />
        </span>
      )}
    </BaseButton>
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
  return (
    <BaseDialog.Root>
      <BaseDialog.Trigger
        className={button({ variant: 'primary', size: 'md' })}
      >
        {trigger}
      </BaseDialog.Trigger>
      <DialogFrame leading={<Brand />} title={title} description={description}>
        <BaseDialog.Close
          className={button({ variant: 'secondary', size: 'md' })}
        >
          {close}
        </BaseDialog.Close>
      </DialogFrame>
    </BaseDialog.Root>
  )
}

export function DialogHeading({
  title,
  description,
}: {
  readonly title: string
  readonly description: string
}) {
  return (
    <>
      <BaseDialog.Title className="text-title-lg">{title}</BaseDialog.Title>
      <BaseDialog.Description
        data-aster-scroll=""
        className="max-h-60 overflow-y-auto text-body-lg wrap-anywhere whitespace-pre-wrap text-muted-foreground"
      >
        {description}
      </BaseDialog.Description>
    </>
  )
}

export function DialogFrame({
  leading,
  title,
  description,
  children,
  size,
  initialFocus,
  finalFocus,
}: LayerProps & {
  readonly leading?: ReactNode
  readonly title: string
  readonly description: string
}) {
  return (
    <DialogLayer
      size={size}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
    >
      {leading}
      <DialogHeading title={title} description={description} />
      {children}
    </DialogLayer>
  )
}
