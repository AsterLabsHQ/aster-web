import { GripVertical } from '@aster/ui/icons'
import { Menu } from '@base-ui/react/menu'
import { Tooltip } from '@base-ui/react/tooltip'
import { useContext, useId, type PointerEvent, type RefObject } from 'react'
import { hints } from './grid-hints'
import { MenuItem, MenuParts } from './menu'

export function GridGrip({
  gridRef,
  label,
  sorted,
  up,
  down,
  open,
  onOpenChange,
  onPress,
  onUp,
  onDown,
}: {
  gridRef: RefObject<HTMLElement | null>
  label: string
  sorted: string | undefined
  up: string
  down: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onPress: (event: PointerEvent) => void
  onUp: (() => void) | undefined
  onDown: (() => void) | undefined
}) {
  const handle = useContext(hints)
  const id = useId()
  if (sorted !== undefined && handle)
    return (
      <>
        <Tooltip.Trigger
          handle={handle}
          payload={sorted}
          aria-disabled
          aria-describedby={id}
          aria-label={label}
          tabIndex={-1}
          className="inline-flex size-6 shrink-0 cursor-not-allowed items-center justify-center rounded-sm text-muted-foreground opacity-60"
        >
          <GripVertical size="sm" />
        </Tooltip.Trigger>
        <span className="hidden" id={id}>
          {sorted}
        </span>
      </>
    )

  // The grid owns pointer capture. It opens the menu on a click without a drag.
  function press(
    event: Parameters<NonNullable<Menu.Trigger.Props['onPointerDown']>>[0],
  ) {
    event.preventBaseUIHandler()
    event.stopPropagation()
    if (event.button !== 0) return
    event.preventDefault()
    onPress(event)
  }
  function mouseDown(
    event: Parameters<NonNullable<Menu.Trigger.Props['onMouseDown']>>[0],
  ) {
    event.preventBaseUIHandler()
  }
  function click(
    event: Parameters<NonNullable<Menu.Trigger.Props['onClick']>>[0],
  ) {
    if (event.detail > 0) event.preventBaseUIHandler()
  }
  return (
    <MenuParts
      trigger={label}
      label={label}
      gridRef={gridRef}
      inGrid
      open={open}
      onOpenChange={onOpenChange}
      toolbarTrigger={
        <Menu.Trigger
          tabIndex={-1}
          aria-label={label}
          onPointerDown={press}
          onMouseDown={mouseDown}
          onClick={click}
          className="inline-flex size-6 shrink-0 cursor-grab items-center justify-center rounded-sm text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <GripVertical size="sm" />
        </Menu.Trigger>
      }
    >
      <MenuItem disabled={!onUp} onSelect={onUp}>
        {up}
      </MenuItem>
      <MenuItem disabled={!onDown} onSelect={onDown}>
        {down}
      </MenuItem>
    </MenuParts>
  )
}
