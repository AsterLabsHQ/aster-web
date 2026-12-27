import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as identity from '../identity'
import type * as shared from '../shared'
import type en from './en.json'

export type Variables = {
  deviceSignedIn: { time: string }
  deviceTimes: { time: string; expiry: string }
  deviceExpiry: { expiry: string }
  deviceEndLabel: { time: string }
  deviceEndDetail: { time: string }
  methodConnected: { time: string }
  methodConnectLabel: { name: string }
  methodDisconnectLabel: { name: string }
  methodDisconnectQuestion: { name: string }
  methodDisconnectDetail: { name: string }
  directoryCount: { count: number }
  directoryActionsOf: { name: string }
  directoryHandoverTitle: { name: string }
  directoryLinkTitle: { name: string }
  directoryLinkExpires: { time: string }
  directoryNotChanged: { name: string }
  directoryInviteTitle: { name: string }
  directoryAddedLinkFailed: { name: string }
  directoryChangeLoginDetail: { name: string }
  directoryResetTitle: { name: string }
  directoryDeactivateTitle: { name: string }
}

export type Message = identity.Message | Plain<keyof typeof en, Variables>

export const useMessages = createLaterMessages<
  Message,
  shared.Variables & identity.Variables & Variables
>('account')
