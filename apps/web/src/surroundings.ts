import type { Places, Workspace } from '@aster/spaces'
import type { ReactNode } from 'react'
import { createContext, useContext } from 'react'
import type { AppLinks } from './addresses'
import type { Access, Api, ProjectType } from './composition'

// A project with its types, as the pages of its items need them.
export type Project = Workspace<ProjectType>
// What the frame gives to every page.
export type Surroundings = {
  // Work that goes on while the person walks to other pages, such as a file
  // that the server writes. It stays mounted until it calls `finish`.
  readonly runBeside: (
    id: string,
    render: (finish: () => void) => ReactNode,
  ) => void
  readonly places: Omit<Places<ProjectType>, 'links'> & {
    readonly links: AppLinks
  }
  readonly api: Api
  readonly me: string
  readonly login: string | undefined
  // Missing where the account has no password that it could change here.
  readonly changePassword: Access['changePassword'] | undefined
  readonly signInError: string | undefined
  readonly tenantAdmin: boolean
}

// An item on the screen, with the part of its project that it needs.
export type OpenedRecord = {
  readonly readOnly: boolean
  readonly workspace: Project
  readonly type: ProjectType
  readonly recordId: string
}

export const FrameContext = createContext<Surroundings | undefined>(undefined)
export function useFrame() {
  const frame = useContext(FrameContext)
  if (!frame) throw new Error('FRAME_MISSING')
  return frame
}
