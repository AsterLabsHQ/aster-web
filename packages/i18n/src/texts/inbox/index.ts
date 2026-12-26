import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

// The values that a text takes.
export type Variables = {
  inboxAsks: { name: string; space: string }
  inboxAsksUnknown: { space: string }
  inboxApproved: { space: string }
  inboxRejected: { space: string }
  inboxSuperseded: { space: string }
  inboxField: { label: string; value: string }
  inboxMerged: { events: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>

export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('items')
