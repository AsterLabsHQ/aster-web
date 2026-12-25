import type { Message } from '@aster/i18n/project-settings'
import type { IconName } from '@aster/ui/icons'
import type { ItemType } from '../api'

export type TypeKind = 'item' | 'task'

// Everything these pages know about the two kinds of types.
const typeKinds: Readonly<
  Record<
    TypeKind,
    {
      readonly icon: IconName
      readonly name: Message
      readonly detail: Message
    }
  >
> = {
  item: { icon: 'Layers', name: 'typeItem', detail: 'typeItemDetail' },
  task: { icon: 'SquareCheck', name: 'typeTask', detail: 'typeTaskDetail' },
}
export const allKinds = ['item', 'task'] as const satisfies readonly TypeKind[]
export const lookOfKind = (kind: TypeKind) => typeKinds[kind]
export const kindOfType = ({ isTask }: Pick<ItemType, 'isTask'>): TypeKind =>
  isTask === true ? 'task' : 'item'
