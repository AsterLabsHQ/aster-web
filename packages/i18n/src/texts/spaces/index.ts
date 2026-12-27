import { createMessages, type Plain } from '../../catalog'
import type * as shared from '../shared'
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
  recycleSpaceTitle: { name: string }
  recycleSpaceConfirm: { name: string }
  recycleProjectTitle: { name: string }
  recycleMoved: { name: string }
  recycleMoveFailed: { name: string }
  recycleRestoreOne: { name: string }
  archiveReturned: { name: string }
  archiveWhen: { date: string }
  archiveBy: { actor: string; date: string }
  archiveDeletedWhen: { actor: string; date: string }
  recycleRestored: { name: string }
  recycleRestoreFailed: { name: string }
  recycleDeletedOn: { date: string }
  recycleProjectMeta: { space: string; date: string }
  spaceAuditOf: { name: string }
  spaceAuditDetailsOf: { event: string; time: string }
  spaceAuditPeopleMore: { names: string; count: number }
  spaceAuditChange: { before: string; after: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>

export const useMessages = createMessages<
  Message,
  shared.Variables & Variables
>()
