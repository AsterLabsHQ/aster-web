import type { Message, useMessages } from '@aster/i18n/invitations'
import type { Grant, Invitation, InvitationRefusal } from './api'

export type Translate = ReturnType<typeof useMessages>

const roles: Record<Grant['role'], Message> = {
  admin: 'memberAdmin',
  member: 'memberPlain',
  viewer: 'inviteViewer',
  editor: 'inviteEditor',
}
export function roleName(t: Translate, grant: Grant) {
  return t(roles[grant.role])
}

const statuses: Record<Invitation['status'], Message> = {
  pending: 'invitePending',
  accepted: 'inviteAccepted',
  declined: 'inviteDeclined',
  expired: 'inviteExpired',
  revoked: 'inviteRevoked',
}
export function statusName(t: Translate, invitation: Invitation) {
  return t(statuses[invitation.status])
}

const refusals: Record<InvitationRefusal, Message> = {
  member: 'inviteAlreadyMember',
  pending: 'inviteAlreadyPending',
  addresses: 'inviteAddressesInvalid',
  grants: 'inviteGrantsInvalid',
  dailyLimit: 'inviteDailyLimit',
  cooldown: 'inviteCooldown',
  mail: 'inviteNoMail',
  forbidden: 'inviteForbidden',
  closed: 'inviteClosed',
  gone: 'memberGone',
  failed: 'inviteFailed',
}
export function refusalText(t: Translate, reason: InvitationRefusal) {
  return t(refusals[reason])
}
