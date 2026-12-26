import type {
  ReactionKey,
  RecordComment,
  RecordComments,
  RecordReaction,
} from './api'

// The order in which reactions stand everywhere.
export const reactionKeys: readonly ReactionKey[] = [
  'thumbs_up',
  'thumbs_down',
  'heart',
  'laugh',
  'celebrate',
  'confused',
  'eyes',
  'rocket',
]

export function withComment(
  page: RecordComments,
  comment: RecordComment,
): RecordComments {
  return {
    ...page,
    items: page.items.map((one) => (one.id === comment.id ? comment : one)),
  }
}

// A thread got a reply, or lost one. Nothing is left of a deleted comment without replies.
export function withReplies(
  page: RecordComments,
  root: string,
  added: 1 | -1,
): RecordComments {
  return {
    ...page,
    items: page.items.flatMap((one) => {
      if (one.id !== root) return one
      const replyCount = Math.max(0, (one.replyCount ?? 0) + added)
      return one.deleted && replyCount === 0 ? [] : { ...one, replyCount }
    }),
  }
}

// A deleted comment keeps its place while somebody has answered it.
export function withoutComment(
  page: RecordComments,
  id: string,
): RecordComments {
  return {
    ...page,
    items: page.items.flatMap((one) => {
      if (one.id !== id) return one
      if ((one.replyCount ?? 0) === 0) return []
      const { authorMemberId: _, ...rest } = one
      return { ...rest, body: '', deleted: true, reactions: [], files: [] }
    }),
  }
}

// What this person pressed and the server does not know yet, by the key of the reaction.
export type Wishes = ReadonlyMap<ReactionKey, boolean>

export function withWishes(
  reactions: readonly RecordReaction[],
  wishes: Wishes | undefined,
  me: string,
): readonly RecordReaction[] {
  return reactionKeys.flatMap((key) => {
    const found = reactions.find((one) => one.key === key)
    const wish = wishes?.get(key)
    if (wish === undefined || wish === (found?.reactedByMe ?? false))
      return found ?? []
    const count = (found?.count ?? 0) + (wish ? 1 : -1)
    if (count <= 0) return []
    const others = (found?.memberIds ?? []).filter((id) => id !== me)
    return {
      key,
      count,
      reactedByMe: wish,
      memberIds: wish ? [...others, me] : others,
    }
  })
}
