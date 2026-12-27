import { expect, it } from 'vitest'
import { invitationRefusal } from '../../apps/web/src/server/invitation-refusal'
import type {
  Grant,
  Invitation,
} from '../../domains/organization/src/invitations/api'
import {
  changedInvitation,
  grantId,
  invitationBatch,
  selectedGrants,
} from '../../domains/organization/src/invitations/model'

const grants: readonly Grant[] = [
  { spaceId: 'design', role: 'admin' },
  { projectId: 'design', role: 'editor' },
]

it('submits the full batch with one shared set of grants and leaves the pasted list intact', () => {
  const pasted =
    '  One@example.test,\nTwo@example.test；three+team@example.test \tfour@example.test'
  const targets = [
    'one@example.test',
    'two@example.test',
    'three+team@example.test',
    'four@example.test',
  ]
  expect(invitationBatch(pasted, grants)).toEqual({
    targets,
    roleGrants: grants,
  })
  expect(invitationBatch(pasted, [])).toEqual({ targets })
  expect(invitationBatch(' , \n', [])).toEqual({ reason: 'empty' })
})

it('names malformed addresses, including long UTF-8 input, and refuses repeated recipients', () => {
  const invalid = '请'.repeat(84) + '@ab'
  const addresses = ['not-an-email', '@empty', 'two@@signs', invalid]
  expect(
    invitationBatch(['keep@example.test', ...addresses].join('、'), grants),
  ).toEqual({ reason: 'invalid', addresses })
  expect(
    invitationBatch('KEEP@example.test;keep@EXAMPLE.test', grants),
  ).toEqual({
    reason: 'duplicate',
    addresses: ['keep@EXAMPLE.test'],
  })
  const limit = '请'.repeat(84) + '@b'
  expect(invitationBatch(limit, [])).toEqual({ targets: [limit] })
})

it('never slices an oversize list or loses selected roles when the picker changes', () => {
  const targets = Array.from(
    { length: 50 },
    (_, n) => 'team' + String(n) + '@example.test',
  )
  const list = targets.join('\n')
  expect(invitationBatch(list, [])).toEqual({ targets })
  expect(invitationBatch(list + ',extra@example.test', [])).toEqual({
    reason: 'limit',
  })

  const available: Grant[] = [
    { projectId: 'design', role: 'viewer' },
    { spaceId: 'studio', role: 'member' },
  ]
  const selected = [...grants, ...available.slice(1)].map((grant) => ({
    id: grantId(grant),
  }))
  expect(selectedGrants(selected, grants, available)).toEqual([
    ...grants,
    available[1],
  ])
  expect(selectedGrants(selected.slice(1), grants, available)).toEqual([
    grants[1],
    available[1],
  ])
  expect(grants).toEqual([
    { spaceId: 'design', role: 'admin' },
    { projectId: 'design', role: 'editor' },
  ])
})

it('requires a new decision when someone else replaces or closes an invitation', () => {
  const open: Invitation = {
    id: 'one',
    target: 'one@example.test',
    status: 'pending',
    createdAt: '2026-06-03T12:00:00Z',
    expiresAt: '2026-06-10T12:00:00Z',
    invitedBy: { id: 'inviter', name: 'Lead' },
    roleGrants: grants,
  }
  expect(changedInvitation(open, { ...open })).toBe(false)
  expect(
    changedInvitation(open, { ...open, expiresAt: '2026-06-12T12:00:00Z' }),
  ).toBe(true)
  for (const status of ['expired', 'accepted', 'revoked', 'declined'] as const)
    expect(changedInvitation(open, { ...open, status })).toBe(true)
  expect(changedInvitation(open, undefined)).toBe(true)
})

it('distinguishes access, deployment, address, link and sending refusals', () => {
  for (const [status, code, expected] of [
    [400, 'invalid_invitation_target', 'addresses'],
    [400, 'invalid_invitation_targets', 'addresses'],
    [400, 'invalid_invitation_role_grant', 'grants'],
    [400, 'invalid_invitation_role_grants', 'grants'],
    [403, 'project_admin_required', 'grants'],
    [403, 'space_admin_required', 'grants'],
    [403, 'tenant_admin_required', 'forbidden'],
    [404, 'invitation_not_found', 'gone'],
    [404, 'space_not_found', 'grants'],
    [404, 'project_not_found', 'grants'],
    [409, 'invitation_pending', 'pending'],
    [409, 'already_tenant_member', 'member'],
    [409, 'invitation_not_open', 'closed'],
    [409, 'identity_key_not_configured', 'mail'],
    [429, 'invitation_resend_rate_limited', 'cooldown'],
    [429, 'invitation_rate_limited', 'dailyLimit'],
    [500, 'invitation_rate_limited', 'failed'],
  ] as const)
    expect(invitationRefusal(status, code)).toBe(expected)
})
