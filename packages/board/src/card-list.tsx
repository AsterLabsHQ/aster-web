import { memo, useLayoutEffect, useState } from 'react'
import {
  setRowY,
  setGridHeight,
  isSelected,
  type WindowItem,
} from '@aster/grid'
import { BoardOption, type BoardMoveMenu } from '@aster/ui'
import type { BoardCard, BoardList } from './types'
import type { Press, CardAction, ColumnProps } from './session'
const Option = memo(function Option({
  measure,
  flow,
  size,
  start,
  index,
  id,
  count,
  card,
  opened,
  selected,
  active,
  showCheckbox,
  loadingLabel,
  unassignedLabel,
  pending,
  dragging,
  moving,
  menu,
  press,
}: {
  size: number
  flow: boolean
  measure: (element: HTMLDivElement | null, index: number) => void
  start: number
  index: number
  id: string
  count: number
  card: BoardCard | undefined
  opened: boolean
  selected: boolean
  active: boolean
  showCheckbox: boolean
  loadingLabel: string
  unassignedLabel: string
  pending: boolean
  dragging: boolean
  moving: string | undefined
  menu: BoardMoveMenu | undefined
  press: (index: number, mode: Press) => void
}) {
  const loaded = card !== undefined
  function bind(element: HTMLDivElement | null) {
    if (element) {
      if (!flow) setRowY(element, start)
      if (!loaded) setGridHeight(element, size)
    }
    measure(loaded || flow ? element : null, index)
  }
  function activate(mode: Press) {
    press(index, mode)
  }
  return (
    <BoardOption
      ref={bind}
      flow={flow}
      index={index}
      id={id}
      count={count}
      selected={selected}
      opened={opened}
      active={active}
      showCheckbox={showCheckbox}
      card={card}
      loadingLabel={loadingLabel}
      unassignedLabel={unassignedLabel}
      pending={pending}
      dragging={dragging}
      moving={moving}
      menu={menu}
      onPress={activate}
    />
  )
})

export function CardList({
  board,
  drag,
  active,
  selected,
  busy,
  press,
  list,
  prefix,
  count,
  items,
  read,
  measure,
  flow = false,
}: Pick<
  ColumnProps,
  'board' | 'drag' | 'active' | 'selected' | 'busy' | 'press'
> & {
  list: BoardList
  prefix: string
  count: number
  flow?: boolean
  items: readonly Pick<WindowItem, 'index' | 'size' | 'start'>[]
  read: (index: number) => BoardCard | undefined
  measure: (element: HTMLDivElement | null, index: number) => void
}) {
  const { selection } = board
  const [action] = useState(() => {
    let current = press
    let owner = list
    return {
      update(next: CardAction, source: BoardList) {
        current = next
        owner = source
      },
      invoke: (index: number, mode: Press) => {
        current(owner, index, mode)
      },
    }
  })
  useLayoutEffect(() => {
    action.update(press, list)
  }, [action, press, list])
  function option(item: Pick<WindowItem, 'index' | 'size' | 'start'>) {
    const { index } = item
    if (index >= count) return null
    const card = read(index)
    return (
      <Option
        key={index}
        count={count}
        measure={measure}
        flow={flow}
        size={item.size}
        start={item.start}
        index={index}
        id={prefix + String(index)}
        card={card}
        opened={!!card && card.id === board.opened}
        selected={!!card && isSelected(selection, card.id)}
        pending={!!card && busy === card.id}
        dragging={
          !!card &&
          drag.dragging?.has(card.id) === true &&
          drag.sources?.get(card.id)?.columnId === list.columnId
        }
        moving={
          card && board.pending?.has(card.id) === true
            ? board.moving?.labels.pending
            : undefined
        }
        menu={
          card && drag.menuId === card.id && drag.menuColumn === list.columnId
            ? drag.menu
            : undefined
        }
        unassignedLabel={board.labels.unassigned}
        active={index === active}
        showCheckbox={selected}
        loadingLabel={board.labels.loading}
        press={action.invoke}
      />
    )
  }
  return items.map(option)
}
