import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type * as spaces from '../spaces'
import type en from './en.json'

// The values that a text takes.
export type Variables = {
  channelsOf: { name: string }
  channelActions: { name: string }
  channelDetail: { host: string; signing: string }
  channelSummary: { name: string; kind: string; state: string; detail: string }
  channelTimes: { created: string; updated: string }
  channelRotateTitle: { name: string }
  channelRotateHint: { channel: string }
  channelDeleteTitle: { name: string }
  channelDeleteHint: { channel: string }
  groupsOf: { name: string }
  groupPeopleCount: { count: number }
  groupEditOne: { name: string }
  groupDepartmentNames: { names: string }
  groupDeactivateTitle: { name: string }
  usageProject: { state: string }
  usageTemplate: { state: string }
  usageTarget: { type: string; name: string }
  usageRule: { target: string; permission: string }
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
