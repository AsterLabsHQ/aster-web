import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import {
  createContext,
  useContext,
  useId,
  useEffect,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'

export const hints = createContext<ReturnType<
  typeof BaseTooltip.createHandle<string>
> | null>(null)

export function GridHint({
  active,
  onOpen,
  label,
  children,
}: {
  active: boolean
  onOpen: ((assistive: boolean) => void) | undefined
  label: string
  children: ReactNode
}) {
  const handle = useContext(hints)
  const id = useId()
  useEffect(() => {
    if (!active || !handle) return
    handle.open(id)
    return () => {
      if (handle.isOpen) handle.close()
    }
  }, [active, handle, id])
  if (!handle) throw Error('GRID_HINT')
  function pressLink(event: PointerEvent<HTMLElement>) {
    if (!onOpen || event.button !== 0) return
    event.preventDefault()
    if (
      event.isTrusted &&
      (event.pointerType === 'mouse' || event.pointerType === 'pen')
    )
      event.currentTarget.setPointerCapture(event.pointerId)
  }
  function releaseLink(event: PointerEvent<HTMLElement>) {
    if (onOpen) event.preventDefault()
  }
  function activate(event: MouseEvent<HTMLElement>) {
    if (onOpen) onOpen(event.detail === 0)
    else if (event.detail === 0) handle?.open(id)
  }
  return (
    <BaseTooltip.Trigger
      handle={handle}
      id={id}
      payload={label}
      tabIndex={-1}
      type="button"
      closeOnClick={false}
      onPointerDown={pressLink}
      onPointerUp={releaseLink}
      onClick={activate}
      className="flex min-w-0 items-center gap-1"
    >
      {children}
    </BaseTooltip.Trigger>
  )
}
