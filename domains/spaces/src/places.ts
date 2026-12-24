import type { NavTarget } from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
import type { ReactNode } from 'react'
import type { ItemType, Space, SpaceIconKey, SpacesApi } from './data/places'

// What the shell gives to every page. The pages know no addresses.
export type Places<Type extends ItemType = ItemType> = {
  readonly api: SpacesApi<Type>
  readonly links: {
    readonly spaces: NavTarget
    readonly space: (spaceId: string) => NavTarget
    readonly project: (spaceId: string, projectId: string) => NavTarget
    // The items of one type in a project.
    readonly module: (
      spaceId: string,
      projectId: string,
      moduleId: string,
    ) => NavTarget
    readonly record: (
      spaceId: string,
      projectId: string,
      recordId: string,
    ) => NavTarget
    // What everybody in the space does, and when.
    readonly schedule: (spaceId: string) => NavTarget
  }
  readonly sidebarButton: ReactNode
  readonly onTitle: (title: string) => void
}

const icons = new Map<SpaceIconKey, IconName>([
  ['building', 'Building2'],
  ['code', 'Code'],
  ['film', 'Film'],
  ['layers', 'Layers'],
  ['rocket', 'Rocket'],
  ['shapes', 'Shapes'],
])
// A space without a symbol of its own shows the house.
export function spaceIcon(space: Space | undefined): IconName {
  return icons.get(space?.iconKey ?? '') ?? 'House'
}
