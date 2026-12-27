import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

export type Variables = {
  teamEditNamed: { name: string }
  teamDepartmentPath: { parent: string; name: string }
  teamDeactivationTitle: { name: string }
  teamInactiveEntry: { name: string }
  teamSavedDetails: { name: string; status: string; visibility: string }
  teamSavedList: { label: string; names: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>
export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('organization')
