import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

export type Variables = {
  hoursFor: { name: string }
  hoursSaved: { name: string }
  hoursFromCalendar: { hours: string }
  hoursPersonal: { hours: string }
  hoursRemaining: { hours: string }
  hoursCap: { hours: string }
  hoursEditNamed: { name: string }
  hoursCollapseNamed: { name: string }
  hoursMore: { name: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>
export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('organization')
