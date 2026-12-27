import type { Answer } from '@aster/platform'
import type { NavTarget, DetailDrawerProps, useOpening } from '@aster/ui'
import type { ReactNode } from 'react'
import type {
  PanoramaApi,
  PanoramaView,
  Place,
  Project,
  Space,
} from './data/api'

export type Context = {
  readonly api: PanoramaApi
  readonly projects: Answer<readonly Project[]>
  readonly spaces: Answer<readonly Space[]>
  readonly onTitle: (title: string) => void
  readonly linkTo: (id: string) => NavTarget
  readonly back: NavTarget
}
export type ItemDrawer = {
  readonly opened: Place | undefined
  readonly onOpen: (place: Place | undefined) => void
  readonly renderItem: (
    props: Pick<DetailDrawerProps, 'focusRequest' | 'returnFocus'> & {
      readonly place: Place
      readonly open: boolean
      readonly onChanged: () => void
      readonly onClose: () => void
    },
  ) => ReactNode
}
export type Command =
  | { readonly kind: 'edit'; readonly view?: PanoramaView }
  | { readonly kind: 'access' | 'delete'; readonly view: PanoramaView }
  | {
      readonly kind: 'remove'
      readonly view: PanoramaView
      readonly places: readonly Place[]
      // The name of the only one, while its page is in memory.
      readonly title: string | undefined
    }
export type Dialog = NonNullable<ReturnType<typeof useOpening<Command>>['now']>
export const commands = {
  edit: 'edit',
  access: 'access',
  remove: 'remove',
  delete: 'delete',
  option: 'option',
  menu: 'Ellipsis',
  tone: 'destructive',
  mark: 'Layers',
  alert: 'CircleAlert',
  plus: 'Plus',
  create: 'primary',
} as const
export function mayManage(view: PanoramaView) {
  return view.visibility === 'shared' && view.canManageAccess
}
export function mayRemove(view: PanoramaView) {
  return view.scope === 'fixed' && view.canEdit
}
export function formatProjects(locale: string, names: readonly string[]) {
  return new Intl.ListFormat(locale).format(names)
}
export function projectNames(view: PanoramaView, projects: readonly Project[]) {
  const included = new Set(view.sources?.map((source) => source.projectId))
  return projects
    .filter((project) => included.has(project.id))
    .map((project) => project.name)
}
