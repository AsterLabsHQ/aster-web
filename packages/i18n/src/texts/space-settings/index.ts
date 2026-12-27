import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type * as spaces from '../spaces'
import type en from './en.json'

// The values that a text takes.
export type Variables = {
  accessWaiting: { date: string }
  accessRequested: { role: string; date: string }
  accessApproveTitle: { name: string }
  accessApproveDetail: { role: string }
  accessRejectTitle: { name: string }
  accessCount: { count: number }
  accessShown: { count: number }
  membersOf: { name: string }
  membersAddTo: { name: string }
  memberRemoveOne: { name: string }
  memberRemove: { name: string }
  memberLeave: { name: string }
  memberStepDown: { name: string }
  settingsSaved: { name: string }
  settingsNotSaved: { name: string }
}

// The texts of the pages of a space are there already.
export type Message = spaces.Message | Plain<keyof typeof en, Variables>

export const useMessages = createLaterMessages<
  Message,
  shared.Variables & spaces.Variables & Variables
>('space-settings')
