import type { Plain } from '../../catalog'
import { createLaterMessages } from '../../later'
import type * as shared from '../shared'
import type en from './en.json'

export type Variables = {
  inviteInvalid: { addresses: string }
  inviteDuplicate: { addresses: string }
  invitePendingNamed: { address: string }
  inviteMemberNamed: { address: string }
  inviteRole: { name: string }
  inviteSpace: { name: string }
  inviteProject: { name: string }
  inviteProjectInSpace: { space: string; name: string }
  inviteBy: { name: string; date: string }
  inviteExpires: { date: string }
  inviteGrant: { name: string; role: string }
  inviteActions: { address: string }
  inviteResendQuestion: { address: string }
  inviteWithdrawQuestion: { address: string }
  inviteChanged: { status: string }
}

export type Message = shared.Message | Plain<keyof typeof en, Variables>

export const useMessages = createLaterMessages<
  Message,
  shared.Variables & Variables
>('organization')
