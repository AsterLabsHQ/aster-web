import type { NavTarget } from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
import type { ReactNode } from 'react'
import type { Space, SpaceIconKey, SpacesApi } from './data/places'

// What the shell gives to every page. The pages know no addresses.
export type Places = {
  readonly api: SpacesApi
  readonly links: {
    readonly spaces: NavTarget
    readonly recycleBin: NavTarget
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
    readonly settings: (spaceId: string) => NavTarget
    readonly audit: (spaceId: string) => NavTarget
  }
  readonly sidebarButton: ReactNode
  readonly onTitle: (title: string) => void
}

export const spaceIcons: readonly {
  readonly key: SpaceIconKey
  readonly icon: IconName
}[] = [
  { key: '', icon: 'House' },
  { key: 'building', icon: 'Building2' },
  { key: 'code', icon: 'Code' },
  { key: 'film', icon: 'Film' },
  { key: 'layers', icon: 'Layers' },
  { key: 'rocket', icon: 'Rocket' },
  { key: 'shapes', icon: 'Shapes' },
]

const icons = new Map<SpaceIconKey, IconName>(
  spaceIcons.map(({ key, icon }) => [key, icon]),
)
// A space without a symbol of its own shows the house.
export function spaceIcon(space: Space | undefined): IconName {
  return icons.get(space?.iconKey ?? '') ?? 'House'
}
