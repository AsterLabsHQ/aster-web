import type { CancellationSignal, Reading } from '@aster/platform'

export type AccessPlace = {
  readonly kind: 'project' | 'space'
  readonly id: string
  readonly review?: boolean
}

export type RequestedRole = 'viewer' | 'editor'
export type AccessRequest = {
  readonly id: string
  readonly applicantMemberId: string
  readonly applicantName: string
  readonly reason: string
  readonly createdAt: string
  readonly status:
    'pending' | 'approved' | 'rejected' | 'withdrawn' | 'closed' | 'superseded'
  readonly requestedRole?: RequestedRole
  readonly revision?: number
}

export type AccessRefusal =
  'hidden' | 'failed' | 'invalid' | 'changed' | 'taken' | 'inactive' | 'key'

type Availability = {
  readonly name: string
  readonly member: boolean
  readonly canRequest: boolean
  readonly pendingRequestId?: string
}

type Reply<T> = Promise<T | AccessRefusal>
type RequestPage = {
  readonly items: readonly AccessRequest[]
  readonly nextCursor?: string
}
export type Application = {
  readonly role: RequestedRole
  readonly reason: string
}
export type Decision =
  | { readonly decision: 'approve'; readonly role: RequestedRole }
  | { readonly decision: 'reject' }

// Bound to the place at the web boundary. Only a project has a withdrawal operation.
export type AccessApi = {
  readonly availability: (signal: CancellationSignal) => Reply<Availability>
  readonly latest: (
    signal: CancellationSignal,
  ) => Reply<AccessRequest | undefined>
  readonly submit: (input: Application, key: string) => Reply<AccessRequest>
  readonly withdraw?: (id: string, revision: number) => Reply<AccessRequest>
  readonly review: (
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Reply<RequestPage>
  readonly detail: (
    id: string,
    signal: CancellationSignal,
  ) => Reply<AccessRequest>
  readonly decide: (
    row: AccessRequest,
    choice: Decision,
  ) => Reply<AccessRequest>
}
export type Access = AccessPlace & { readonly api: AccessApi }

type Status = {
  readonly name: string
  readonly canRequest: boolean
  readonly request: AccessRequest | undefined
}
export type AccessStatus = Status | 'member' | 'hidden'

// Never read history or disclose anything about a place before availability.
export async function readStatus(
  api: Pick<AccessApi, 'availability' | 'latest' | 'detail'>,
  signal: CancellationSignal,
): Promise<AccessStatus | 'failed'> {
  const available = await api.availability(signal)
  if (typeof available === 'string')
    return available === 'hidden' ? 'hidden' : 'failed'
  if (available.member) return 'member'
  const { name, canRequest, pendingRequestId } = available
  const request =
    pendingRequestId === undefined
      ? await api.latest(signal)
      : await api.detail(pendingRequestId, signal)
  if (typeof request === 'string')
    return request === 'hidden' ? 'hidden' : 'failed'
  // A decision between the two reads can also change membership or eligibility.
  if (pendingRequestId !== undefined && request?.status !== 'pending') {
    const current = await api.availability(signal)
    if (typeof current === 'string')
      return current === 'hidden' ? 'hidden' : 'failed'
    if (current.member) return 'member'
    if (current.pendingRequestId !== undefined) return 'failed'
    return { name: current.name, canRequest: current.canRequest, request }
  }
  return { name, canRequest, request }
}

export function accessReading({
  kind,
  id,
  api,
}: Access): Reading<AccessStatus> {
  return {
    kind: 'preview',
    name: ['access', kind, id],
    staleTime: 0,
    every: 30_000,
    read: async (signal) => {
      const result = await readStatus(api, signal)
      // A failed background check must leave an unsent reason in the form.
      if (result === 'failed') throw new Error('ACCESS_READ')
      return result
    },
  }
}

export type ReviewPage = RequestPage & { readonly refusal?: AccessRefusal }

export function reviewReading({ kind, id, api }: Access) {
  return {
    kind: 'preview' as const,
    name: ['review', kind, id],
    staleTime: 0,
    read: async (
      cursor: string | undefined,
      signal: CancellationSignal,
    ): Promise<ReviewPage> => {
      const result = await api.review(cursor, signal)
      return typeof result === 'string'
        ? { items: [], refusal: result }
        : result
    },
  }
}
