import type { HitGeometry } from './scale'
import { sameDates } from './schedule'
import type {
  TimelineBar,
  TimelineDependency,
  TimelineDependencyKind,
  TimelineLinkChange,
  TimelineLinking,
  TimelineProposal,
} from './types'

export function linkKindChange(
  dependencyId: string,
  current: string,
  kind: TimelineDependencyKind,
): TimelineLinkChange | undefined {
  if (current === kind) return undefined
  return { type: 'change', dependencyId, kind }
}

export function needsReview(
  change: TimelineProposal['change'],
  proposal: TimelineProposal,
) {
  if ('type' in change) return proposal.bars.length !== 0
  const [bar] = proposal.bars
  return (
    proposal.bars.length !== 1 ||
    bar?.barId !== change.barId ||
    !sameDates(bar, change)
  )
}

type Kinds = TimelineLinking['kinds']

export function assertLinkKinds(kinds: Kinds) {
  const first = kinds[0]?.kind
  const second = kinds[1]?.kind
  if (first === 'finish-to-start' && kinds.length === 1) return first
  if (
    kinds.length === 2 &&
    ((first === 'finish-to-start' && second === 'finish-to-finish') ||
      (first === 'finish-to-finish' && second === 'finish-to-start'))
  )
    return first
  throw Error('TIMELINE_LINK_KINDS')
}

export type LinkBar = {
  readonly bar: TimelineBar
  readonly row: number
}

type Hit = LinkBar & HitGeometry
type Adjacent = readonly TimelineDependency[] | undefined

function canLink(source: TimelineBar, target: TimelineBar, adjacent: Adjacent) {
  if (source.id === target.id || target.editable !== true) return false
  if (adjacent)
    return !adjacent.some(
      ({ from, to }) => from.barId === target.id || to.barId === target.id,
    )
  // The card still lists dependencies when the lines are hidden.
  const { predecessors, successors } = source.detail
  return (
    !predecessors.some((link) => link.target?.barId === target.id) &&
    !successors.some((link) => link.target?.barId === target.id)
  )
}

function dropKind(hit: Hit, x: number, kinds: Kinds): TimelineDependencyKind {
  return hit.bar.milestone !== true &&
    x >= hit.x + hit.width / 2 &&
    kinds.some(({ kind }) => kind === 'finish-to-finish')
    ? 'finish-to-finish'
    : 'finish-to-start'
}

type Pointer = {
  readonly resultKey: string
  readonly pointerId: number
  readonly x: number
  readonly y: number
}

export type LinkDrag =
  | (Pointer & {
      readonly source: LinkBar
      readonly target: LinkBar | undefined
      readonly kind: TimelineDependencyKind
      readonly blocked: boolean
    })
  | null

export type LinkDragEvent =
  | { type: 'cancel' }
  | (Pointer & {
      type: 'press'
      source: LinkBar
      kinds: Kinds
    })
  | (Pointer & {
      type: 'move' | 'drop'
      hit: Hit | undefined
      adjacent: Adjacent
      kinds: Kinds
    })

export function linkDrag(
  state: LinkDrag,
  event: LinkDragEvent,
): {
  state: LinkDrag
  change: Extract<TimelineLinkChange, { type: 'add' }> | undefined
} {
  if (event.type === 'cancel') return { state: null, change: undefined }
  const { pointerId, resultKey, x, y, kinds } = event
  if (event.type === 'press') {
    if (state || event.source.bar.editable !== true)
      return { state, change: undefined }
    return {
      state: {
        source: event.source,
        resultKey,
        pointerId,
        x,
        y,
        target: undefined,
        blocked: false,
        kind: assertLinkKinds(kinds),
      },
      change: undefined,
    }
  }
  if (!state || state.resultKey !== resultKey)
    return { state: null, change: undefined }
  if (state.pointerId !== pointerId) return { state, change: undefined }
  const { source } = state
  const { hit, adjacent } = event
  const target = hit && canLink(source.bar, hit.bar, adjacent) ? hit : undefined
  const kind = target ? dropKind(target, x, kinds) : assertLinkKinds(kinds)
  if (event.type === 'drop')
    return {
      state: null,
      change: target
        ? { type: 'add', from: source.bar.id, to: target.bar.id, kind }
        : undefined,
    }
  return {
    state: { ...state, x, y, target, kind, blocked: !!hit && !target },
    change: undefined,
  }
}
