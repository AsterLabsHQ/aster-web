import type { Choice } from '@aster/ui'
import type { Member, ProjectRole } from '../../data/members'
import type { Assignment, Batch, Preview, Selection } from './api'

export const kinds: readonly Assignment[] = ['assignee', 'roles', 'nodeOwners']
export type Draft = {
  readonly successor: Choice | null
  readonly kinds: readonly Assignment[]
  readonly types: readonly Choice[]
}
export type Source = { readonly id: string; readonly name: string }
export type Submitted = {
  readonly projectId: string
  readonly member: Source
  readonly draft: Draft
  readonly id: string
  readonly eligible: number
}

export function successors(
  members: readonly Member<ProjectRole>[],
  memberId: string,
) {
  return members.filter(
    ({ id, kind, disabled }) =>
      id !== memberId && kind === 'human' && !disabled,
  )
}

export function fieldsError(
  draft: Draft,
  people: readonly Source[],
  types: readonly Source[],
) {
  if (!people.length) return 'handoverNobody' as const
  if (draft.successor && !people.some(({ id }) => id === draft.successor?.id))
    return 'handoverMembers' as const
  if (draft.types.length > 100) return 'handoverTypeLimit' as const
  if (draft.types.some((one) => !types.some(({ id }) => id === one.id)))
    return 'handoverMissingType' as const
  if (draft.kinds.length === 0) return 'handoverPickKind' as const
  return
}

// An empty type picker includes every type. An empty set of assignments is invalid.
export function selection(
  memberId: string,
  draft: Draft,
): Selection | undefined {
  const { successor, types } = draft
  const included = kinds.filter((kind) => draft.kinds.includes(kind))
  if (
    !successor ||
    successor.id === memberId ||
    !included.length ||
    types.length > 100
  )
    return
  return {
    memberId,
    successorId: successor.id,
    kinds: included,
    ...(types.length > 0 && { typeIds: types.map(({ id }) => id) }),
  }
}

export function confirm(input: Selection, preview: Preview) {
  if (preview.eligibleItems === 0) return
  return { ...input, previewHash: preview.previewHash }
}

export function running(batch: Batch) {
  return batch.status === 'queued' || batch.status === 'running'
}

export function remaining(batch: Batch, eligible: number) {
  return {
    untried: batch.totalItems - batch.changedItems - batch.rejectedItems,
    outside: Math.max(0, eligible - batch.totalItems),
  }
}
