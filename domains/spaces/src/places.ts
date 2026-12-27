import type { Choice, NavTarget } from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
import type { ReactNode } from 'react'
import type { AccessPlace } from './data/access'
import type { Person } from './data/members'
import type { ItemType, Space, SpaceIconKey, SpacesApi } from './data/places'

export function personChoice({
  id,
  name,
  kind,
}: Person): Extract<Choice, { kind: 'person' }> {
  return { kind: 'person', id, label: name, agent: kind === 'agent' }
}

// What the shell gives to every page. The pages know no addresses.
export type Places<Type extends ItemType = ItemType> = {
  readonly access: (place: AccessPlace) => ReactNode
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

const icons = new Map<string, IconName>(
  spaceIcons.map(({ key, icon }) => [key, icon]),
)
// A space without a symbol of its own shows the house.
export function spaceIcon(space: Space | undefined): IconName {
  return icons.get(space?.iconKey ?? '') ?? 'House'
}
