import { Menu } from '@base-ui/react/menu'
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { MenuAction, MenuGroup, MenuSeparator } from './menu'
import { popupSurface } from './popup-surface'
import { useScope } from './scope'
import type { BoardColumnData } from './board-data'
import { ColumnMark } from './board-mark'

export type BoardMoveMenu = {
  label: string
  current: string | undefined
  columns: readonly BoardColumnData[]
  reason: (id: string) => string | undefined
  choose: (id: string) => void
  close: () => void
  up?: string | undefined
  down?: string | undefined
  step: (direction: number) => void
  canStep: (direction: number) => boolean
}

export function MoveMenu({ menu }: { menu: BoardMoveMenu }) {
  const { host } = useScope()
  const anchor = useRef<HTMLSpanElement>(null)
  const [initial, setInitial] = useState<HTMLDivElement | null>(null)
  const first = menu.columns.find(
    ({ id }) => id !== menu.current && menu.reason(id) === undefined,
  )
  const canUp = menu.up !== undefined && menu.canStep(-1)
  const canDown = menu.down !== undefined && menu.canStep(1)
  // The board opens this menu without a trigger. Base UI takes over on focus.
  useLayoutEffect(() => {
    initial?.focus()
  }, [initial])
  function change(open: boolean, details: Menu.Root.ChangeEventDetails) {
    if (!open && details.reason !== 'item-press') menu.close()
  }
  function destination({ id, title, mark }: BoardColumnData) {
    const reason = menu.reason(id)
    function choose() {
      menu.choose(id)
    }
    return (
      <MenuAction
        key={id}
        ref={id === first?.id ? setInitial : undefined}
        mark={<ColumnMark mark={mark} />}
        description={reason}
        current={id === menu.current}
        disabled={id === menu.current || reason !== undefined}
        onSelect={choose}
      >
        {title}
      </MenuAction>
    )
  }
  function up() {
    menu.step(-1)
  }
  function down() {
    menu.step(1)
  }
  function contain(event: KeyboardEvent) {
    event.stopPropagation()
  }
  return (
    <Menu.Root open onOpenChange={change}>
      <span
        aria-hidden="true"
        ref={anchor}
        className="pointer-events-none absolute inset-0"
      />
      <Menu.Portal container={host}>
        <Menu.Positioner
          anchor={anchor}
          align="start"
          sideOffset={6}
          className="z-popover"
        >
          <Menu.Popup
            aria-label={menu.label}
            finalFocus={false}
            onKeyDown={contain}
            className={popupSurface({ kind: 'menu' })}
          >
            <MenuGroup label={menu.label}>
              {menu.columns.map(destination)}
            </MenuGroup>
            {menu.up !== undefined && menu.down !== undefined && (
              <>
                <MenuSeparator />
                <MenuAction
                  ref={!first && canUp ? setInitial : undefined}
                  disabled={!canUp}
                  onSelect={up}
                >
                  {menu.up}
                </MenuAction>
                <MenuAction
                  ref={!first && !canUp && canDown ? setInitial : undefined}
                  disabled={!canDown}
                  onSelect={down}
                >
                  {menu.down}
                </MenuAction>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
