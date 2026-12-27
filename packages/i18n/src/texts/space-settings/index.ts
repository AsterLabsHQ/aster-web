import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type * as spaces from '../spaces'
import type en from './en.json'

// The values that a text takes.
export type Variables = {
  memberActionsOf: { name: string }
  memberHandoverTitle: { name: string }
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
  handoverPlace: { name: string; space: string }
  handoverChosenTypes: { names: string }
  handoverSource: { name: string; project: string }
  handoverTarget: { name: string; successor: string; project: string }
  handoverProject: { name: string }
  handoverOpen: { number: number }
  handoverItems: { count: number }
  handoverEligible: { count: number }
  handoverHidden: { count: number }
  handoverBlocked: { count: number }
  handoverOmitted: { count: number }
  handoverChanged: { count: number }
  handoverRejected: { count: number }
  handoverUntried: { count: number }
  handoverOutside: { count: number }
  handoverProgress: { done: number; count: number }
}

// The texts of the pages of a space are there already.
export type Message = spaces.Message | Plain<keyof typeof en, Variables>

export const useMessages = createLaterMessages<
  Message,
  shared.Variables & spaces.Variables & Variables
>('space-settings')
