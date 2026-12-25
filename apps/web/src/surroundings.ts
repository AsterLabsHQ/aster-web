import type { Places, Workspace } from '@aster/spaces'
import { createContext, useContext } from 'react'
import type { AppLinks } from './addresses'
import type { Api } from './composition'

// What the frame gives to every page.
export type Surroundings = {
  readonly places: Omit<Places, 'links'> & { readonly links: AppLinks }
  readonly api: Api
  readonly me: string
  readonly tenantAdmin: boolean
}

// What a page shows about, which its address names.
export type OfSpace = { readonly spaceId: string }
export type OfProject = OfSpace & { readonly projectId: string }
export type OfRecord = OfProject & { readonly recordId: string }

// An item on the screen, with the part of its project that it needs.
export type OpenedRecord = {
  readonly workspace: Workspace
  readonly type: Workspace['types'][number]
  readonly recordId: string
}

export const FrameContext = createContext<Surroundings | undefined>(undefined)
export function useFrame() {
  const frame = useContext(FrameContext)
  if (!frame) throw new Error('FRAME_MISSING')
  return frame
}
