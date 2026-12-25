import { createMessages, type Plain } from '../../catalog'
import type * as shared from '../shared'
import type en from './en.json'

// The values that a text takes.
export type Variables = {
  signInTo: { organization: string }
  invitationTitle: { name: string }
  invitationDetail: { organization: string }
  directoryCount: { count: number }
  directoryActionsOf: { name: string }
  directoryLinkTitle: { name: string }
  directoryLinkExpires: { time: string }
  directoryNotChanged: { name: string }
  directoryInviteTitle: { name: string }
  directoryAddedLinkFailed: { name: string }
  directoryChangeLoginDetail: { name: string }
  directoryResetTitle: { name: string }
  directoryDeactivateTitle: { name: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>

export const useMessages = createMessages<
  Message,
  shared.Variables & Variables
>()
