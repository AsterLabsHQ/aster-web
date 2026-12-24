import type { NavTarget } from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
import type { ReactNode } from 'react'
import type { Space, SpaceIconKey, SpacesApi } from './data/places'

// What the shell gives to every page. The pages know no addresses.
export type Places = {
  readonly api: SpacesApi
  readonly links: {
    readonly spaces: NavTarget
    readonly space: (spaceId: string) => NavTarget
    readonly project: (spaceId: string, projectId: string) => NavTarget
    readonly record: (
      spaceId: string,
      projectId: string,
      recordId: string,
    ) => NavTarget
    // What everybody in the space does, and when.
    readonly schedule: (spaceId: string) => NavTarget
    // Without a project, those of the space.
    readonly members: (spaceId: string, projectId?: string) => NavTarget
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
