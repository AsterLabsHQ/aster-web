import { bytes } from '@aster/ui'
import type { Batch, Grant, Invitation } from './api'

export type AddressProblem =
  | { readonly reason: 'empty' | 'limit' }
  | {
      readonly reason: 'invalid' | 'duplicate'
      readonly addresses: readonly string[]
    }

// Normalize for comparison and the request. The editor keeps the exact pasted list.
export function invitationBatch(
  text: string,
  grants: readonly Grant[],
): Batch | AddressProblem {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  const invalid = new Set<string>()
  const entries = text.split(/[\s,;，；、]+/u).filter(Boolean)
  if (!entries.length) return { reason: 'empty' }
  for (const entry of entries) {
    const normalized = entry.toLowerCase()
    if (bytes(normalized) > 254 || !/^[^@\s]+@[^@\s]+$/u.test(normalized))
      invalid.add(entry)
    else if (seen.has(normalized)) repeated.add(entry)
    else seen.add(normalized)
  }
  if (invalid.size) return { reason: 'invalid', addresses: [...invalid] }
  if (repeated.size) return { reason: 'duplicate', addresses: [...repeated] }
  if (entries.length > 50) return { reason: 'limit' }
  const targets = [...seen]
  return grants.length ? { targets, roleGrants: grants } : { targets }
}

export function grantId(grant: Grant) {
  return 'spaceId' in grant
    ? 'space:' + grant.spaceId
    : 'project:' + grant.projectId
}

export function selectedGrants(
  selected: readonly { readonly id: string }[],
  grants: readonly Grant[],
  available: readonly Grant[],
) {
  const lookup = new Map(
    [...available, ...grants].map((grant) => [grantId(grant), grant]),
  )
  return selected.map(({ id }) => {
    const grant = lookup.get(id)
    if (!grant) throw new Error('INVITATION_GRANT')
    return grant
  })
}

export function changedInvitation(
  before: Invitation,
  current: Invitation | undefined,
) {
  return current?.status !== 'pending' || before.expiresAt !== current.expiresAt
}
