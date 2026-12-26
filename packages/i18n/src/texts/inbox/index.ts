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
  inboxPending: { space: string }
  inboxAccessChanged: { space: string }
  inboxMerged: { count: number }
  inboxMoved: { item: string; from: string; to: string }
  inboxStatus: { item: string }
  inboxWorkflow: { item: string }
  inboxStepDone: { item: string }
  inboxStepReturned: { item: string }
  inboxAssignees: { item: string }
  inboxStepAssignees: { item: string }
  inboxRoles: { item: string }
  inboxComment: { item: string }
  inboxItemArchived: { item: string }
  inboxRestored: { item: string }
  inboxItemDeleted: { item: string }
  inboxRecovered: { item: string }
  inboxType: { item: string }
  inboxTerminated: { item: string }
  inboxResumed: { item: string }
  inboxFrozen: { item: string }
  inboxUnfrozen: { item: string }
  inboxMention: { name: string; item: string }
  inboxReply: { name: string; item: string }
  inboxReplyUnknown: { item: string }
  inboxMentionUnknown: { item: string }
  inboxIssue: { item: string }
  inboxAssigned: { item: string }
  inboxStepAssigned: { item: string }
  inboxNamedStepAssigned: { item: string; node: string }
  inboxDueItem: { item: string }
  inboxImportFile: { title: string; file: string }
  inboxStep: { item: string; node: string }
  inboxUnnamedStep: { item: string }
  inboxDueSoon: { item: string; date: string }
  inboxOverdue: { item: string; date: string }
  inboxImportRows: {
    count: number
    created: number
    failed: number
    skipped: number
  }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>

export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('items')
