import type { CancellationSignal } from '@aster/platform'

type Named = { readonly id: string; readonly name: string }
export type Places = {
  readonly spaces: readonly (Named & { readonly role: 'admin' | 'member' })[]
  readonly projects: readonly (Named & { readonly spaceId: string })[]
}

export type Grant =
  | { readonly spaceId: string; readonly role: 'admin' | 'member' }
  | { readonly projectId: string; readonly role: 'admin' | 'editor' | 'viewer' }

export type Invitation = {
  readonly id: string
  readonly target: string
  readonly invitedBy: Named
  readonly createdAt: string
  readonly expiresAt: string
  readonly roleGrants: readonly Grant[]
  readonly status: 'pending' | 'expired' | 'accepted' | 'declined' | 'revoked'
}

export type Batch = {
  readonly targets: readonly string[]
  readonly roleGrants?: readonly Grant[]
}

export type InvitationRefusal =
  | 'member'
  | 'pending'
  | 'addresses'
  | 'grants'
  | 'dailyLimit'
  | 'cooldown'
  | 'mail'
  | 'forbidden'
  | 'closed'
  | 'gone'
  | 'failed'

type RefusedAddress = {
  readonly reason: 'member' | 'pending'
  readonly index: number
}

export type InvitationPage = {
  readonly items: readonly Invitation[]
  readonly nextCursor?: string
}

export type InvitationsApi = {
  readonly list: (
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<InvitationPage | null>
  readonly places: (signal: CancellationSignal) => Promise<Places>
  readonly create: (
    batch: Batch,
  ) => Promise<
    | { readonly items: readonly Invitation[] }
    | RefusedAddress
    | InvitationRefusal
  >
  readonly resend: (id: string) => Promise<Invitation | InvitationRefusal>
  readonly withdraw: (id: string) => Promise<undefined | InvitationRefusal>
}
