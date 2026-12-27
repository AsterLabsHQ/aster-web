import type { InvitationRefusal } from '@aster/organization/invitations'

export function invitationRefusal(
  status: number,
  code: string,
): InvitationRefusal {
  if (status === 400) {
    switch (code) {
      case 'invalid_invitation_target':
      case 'invalid_invitation_targets':
        return 'addresses'
      case 'invalid_invitation_role_grant':
      case 'invalid_invitation_role_grants':
        return 'grants'
    }
  }
  if (status === 403) {
    if (code === 'tenant_admin_required') return 'forbidden'
    if (code === 'project_admin_required' || code === 'space_admin_required')
      return 'grants'
  }
  if (status === 404) {
    if (code === 'invitation_not_found') return 'gone'
    if (code === 'project_not_found' || code === 'space_not_found')
      return 'grants'
  }
  if (status === 409) {
    switch (code) {
      case 'already_tenant_member':
        return 'member'
      case 'invitation_pending':
        return 'pending'
      case 'invitation_not_open':
        return 'closed'
      case 'identity_key_not_configured':
        return 'mail'
    }
  }
  if (status === 429) {
    if (code === 'invitation_rate_limited') return 'dailyLimit'
    if (code === 'invitation_resend_rate_limited') return 'cooldown'
  }
  return 'failed'
}
