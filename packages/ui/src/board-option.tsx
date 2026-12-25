import type { Ref } from 'react'
import { type BoardMoveMenu, MoveMenu } from './board-move-menu'
import type { BoardCardData } from './board-data'
import { type Press, Card } from './board-card'
import { WindowPart, roles, Placeholder } from './board-window'

export function BoardOption({
  ref,
  flow,
  dragging,
  moving,
  menu,
  id,
  index,
  count,
  selected,
  opened,
  active,
  showCheckbox,
  card,
  loadingLabel,
  unassignedLabel,
  pending,
  onPress,
}: {
  ref: Ref<HTMLDivElement>
  flow: boolean
  dragging: boolean
  moving: string | undefined
  menu: BoardMoveMenu | undefined
  id: string
  index: number
  count: number
  selected: boolean
  opened: boolean
  active: boolean
  showCheckbox: boolean
  card: BoardCardData | undefined
  loadingLabel: string
  unassignedLabel: string
  pending: boolean
  onPress: Press
}) {
  return (
    <WindowPart
      role={roles.card}
      flow={flow}
      loading={card === undefined}
      opened={opened}
      ref={ref}
      id={id}
      index={index}
      active={active}
      label={card ? undefined : loadingLabel}
      count={count}
      selected={selected}
    >
      {card ? (
        <Card
          card={card}
          dragging={dragging}
          moving={moving}
          selected={selected}
          showCheckbox={showCheckbox}
          pending={pending}
          unassignedLabel={unassignedLabel}
          onPress={onPress}
        />
      ) : (
        <Placeholder />
      )}
      {menu && <MoveMenu menu={menu} />}
    </WindowPart>
  )
}
