import {
  Toast,
  type ToastObject,
  type UseToastManagerReturnValue,
} from '@base-ui/react/toast'
import { CircleAlert, CircleCheck, TriangleAlert } from '@aster/ui/icons'
import { cva } from 'class-variance-authority'
import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  Fragment,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { ActionTrigger } from './controls'
import { IconButton } from './icon-button'
import { useScope } from './scope'

export type ToastMessage = {
  readonly id?: string
  readonly tone?: 'success' | 'warning' | 'destructive'
  readonly title: string
  readonly detail?: string
  readonly action?: { readonly label: string; readonly onSelect: () => void }
}

type ToasterProps = {
  labels: { region: string; close: string }
  children: ReactNode
}

type ToastControls = {
  show: (message: ToastMessage) => string
  close: (id: string) => void
}

const Controls = createContext<ToastControls | null>(null)

export function useToast(): ToastControls {
  const controls = useContext(Controls)
  if (!controls) throw new Error('UI_TOASTER_REQUIRED')
  return controls
}

export function Toaster({ labels, children }: ToasterProps) {
  return (
    <Toast.Provider limit={3} timeout={6000}>
      <Notifications labels={labels}>{children}</Notifications>
    </Toast.Provider>
  )
}

const icons = {
  success: CircleCheck,
  warning: TriangleAlert,
  destructive: CircleAlert,
}

const icon = cva('flex h-5 shrink-0 items-center', {
  variants: {
    tone: {
      success: 'text-success-text',
      warning: 'text-warning-text',
      destructive: 'text-destructive-text',
    },
  },
})

type Manager = UseToastManagerReturnValue<ToastMessage>
function createControls(
  add: Manager['add'],
  close: Manager['close'],
): ToastControls {
  let announcement = 0
  return {
    close,
    show(message) {
      const urgent = message.tone === 'destructive'
      const action = message.action
      announcement += 1
      let closed = false
      const id = add({
        id: message.id,
        // Replace the live text even when the same result arrives twice.
        title: <Fragment key={announcement}>{message.title}</Fragment>,
        description: message.detail,
        priority: urgent ? 'high' : 'low',
        timeout: urgent ? 0 : action ? 10000 : undefined,
        data: message,
        onClose() {
          closed = true
        },
        actionProps: action && {
          onClick() {
            if (closed) return
            close(id)
            action.onSelect()
          },
        },
      })
      return id
    },
  }
}

function containEscape(event: KeyboardEvent) {
  // Keep dismissal local when a modal is open underneath.
  if (event.key === 'Escape') event.stopPropagation()
}

function Notifications({ labels, children }: ToasterProps) {
  const { host } = useScope()
  const { add, close, toasts } = Toast.useToastManager<ToastMessage>()
  const controls = useMemo(() => createControls(add, close), [add, close])

  // Base UI keeps limited toasts queued. A displaced result must not return.
  useLayoutEffect(() => {
    for (const toast of toasts) {
      if (toast.limited === true && toast.transitionStatus !== 'ending')
        close(toast.id)
    }
  }, [close, toasts])

  return (
    <Controls.Provider value={controls}>
      {children}
      <Toast.Portal container={host}>
        <Toast.Viewport
          data-toast-region=""
          aria-label={labels.region}
          className="pointer-events-none fixed right-4 bottom-4 left-4 z-toast max-w-90"
          onKeyDown={containEscape}
        >
          {toasts.map((toast) => (
            <ToastCard key={toast.id} toast={toast} closeLabel={labels.close} />
          ))}
        </Toast.Viewport>
      </Toast.Portal>
    </Controls.Provider>
  )
}

function ToastIcon({ tone }: { tone: NonNullable<ToastMessage['tone']> }) {
  const Icon = icons[tone]
  return (
    <span className={icon({ tone })}>
      <Icon />
    </span>
  )
}

type MessageToast = ToastObject<ToastMessage> & { data: ToastMessage }

function assertMessageToast(
  toast: ToastObject<ToastMessage>,
): asserts toast is MessageToast {
  if (toast.data === undefined) throw new Error('UI_TOAST_MESSAGE_REQUIRED')
}

function ToastCard({
  toast,
  closeLabel,
}: {
  toast: ToastObject<ToastMessage>
  closeLabel: string
}) {
  const { close } = useToast()
  function dismiss() {
    close(toast.id)
  }
  assertMessageToast(toast)
  const message = toast.data
  return (
    <Toast.Root
      toast={toast}
      swipeDirection="left"
      data-toast=""
      className="absolute bottom-0 w-full rounded-md border border-border bg-popover text-popover-foreground shadow-overlay"
    >
      <Toast.Content className="flex items-start gap-2 p-3">
        {message.tone && <ToastIcon tone={message.tone} />}
        <div className="min-w-0 grow">
          <Toast.Title className="text-body font-medium wrap-anywhere" />
          <Toast.Description className="mt-1 text-caption wrap-anywhere text-muted-foreground" />
          {message.action && (
            <div className="mt-2">
              <ActionTrigger
                Trigger={Toast.Action}
                trigger={message.action.label}
              />
            </div>
          )}
        </div>
        <div className="flex h-5 shrink-0 items-center">
          <IconButton
            icon="X"
            tooltip={false}
            label={closeLabel}
            onClick={dismiss}
          />
        </div>
      </Toast.Content>
    </Toast.Root>
  )
}
