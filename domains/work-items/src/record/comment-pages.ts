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

// How many replies the server shows with the comment that they answer.
const latest = 3

// Changes one comment, or takes it away, wherever it stands on the page.
export function withChanged(
  page: RecordComments,
  id: string,
  change: (comment: RecordComment) => RecordComment | undefined,
): RecordComments {
  const changed = (items: readonly RecordComment[]) =>
    items.flatMap((one) => (one.id === id ? (change(one) ?? []) : one))
  return {
    ...page,
    items: changed(page.items).map((one) =>
      one.latestReplies === undefined
        ? one
        : { ...one, latestReplies: changed(one.latestReplies) },
    ),
  }
}

// The thread of a comment got a reply.
export const withReply = (
  page: RecordComments,
  root: string,
  reply: RecordComment,
) =>
  withChanged(page, root, (one) => ({
    ...one,
    replyCount: (one.replyCount ?? 0) + 1,
    latestReplies: [...(one.latestReplies ?? []), reply].slice(-latest),
  }))

// Nothing is left of a deleted comment without replies.
export const withoutReply = (page: RecordComments, root: string, id: string) =>
  withChanged(
    withChanged(page, id, () => undefined),
    root,
    (one) => {
      const replyCount = Math.max(0, (one.replyCount ?? 0) - 1)
      return one.deleted && replyCount === 0
        ? undefined
        : { ...one, replyCount }
    },
  )

// A deleted comment keeps its place while somebody has answered it.
export function deletedComment(comment: RecordComment) {
  if ((comment.replyCount ?? 0) === 0) return
  const { authorMemberId: _, actions: __, ...rest } = comment
  return { ...rest, body: '', deleted: true, reactions: [], files: [] } as const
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
