import { useLocale, useMomentTexts } from '@aster/i18n'
import { useMessages, type Message } from '@aster/i18n/work-items'
import type { IconName } from '@aster/ui/icons'
import type { CalendarDate } from '@aster/ui'
import type { WorkItemComment, WorkItemPeople } from '../types'
import type { ReactionKey, RecordComment } from './api'
import { reactionKeys, withWishes } from './comment-pages'
import type { RecordCommentsState, UnsentComment } from './use-comments'

const looks: Readonly<
  Record<ReactionKey, { readonly icon: IconName; readonly name: Message }>
> = {
  thumbs_up: { icon: 'ThumbsUp', name: 'reactionThumbsUp' },
  thumbs_down: { icon: 'ThumbsDown', name: 'reactionThumbsDown' },
  heart: { icon: 'Heart', name: 'reactionHeart' },
  laugh: { icon: 'Laugh', name: 'reactionLaugh' },
  celebrate: { icon: 'PartyPopper', name: 'reactionCelebrate' },
  confused: { icon: 'Meh', name: 'reactionConfused' },
  eyes: { icon: 'Eye', name: 'reactionEyes' },
  rocket: { icon: 'Rocket', name: 'reactionRocket' },
}

// The comments of the server, and those on their way to it, in the words of the feed.
export function useCommentTexts({
  comments: { discard, retry, wishesOf, me },
  people,
  today,
}: {
  readonly comments: RecordCommentsState
  readonly people: WorkItemPeople
  readonly today: CalendarDate
}) {
  const t = useMessages()
  const list = new Intl.ListFormat(useLocale(), { type: 'conjunction' })
  const moment = useMomentTexts(today)
  function person(id: string) {
    return (
      people.find(id) ?? {
        kind: 'person' as const,
        id,
        label: t('panelUnknownValue'),
      }
    )
  }
  function namesOf(ids: readonly string[], count: number) {
    const names = ids.map((id) => person(id).label)
    const more = count - names.length
    return list.format(
      more > 0 ? [...names, t('reactionMore', { count: more })] : names,
    )
  }
  function toOne({
    id,
    body,
    authorMemberId,
    createdAt,
    updatedAt,
    deleted,
    reactions,
    files,
    replyCount = 0,
    parentCommentId,
    actions,
  }: RecordComment): WorkItemComment {
    return {
      id,
      author: person(authorMemberId ?? id),
      text: body,
      deleted: deleted === true,
      edited: deleted !== true && createdAt !== updatedAt,
      time: moment(new Date(createdAt)),
      parent: parentCommentId,
      replies: replyCount,
      actions,
      files,
      reactions: reactionKeys.map((key) => {
        const found = withWishes(reactions, wishesOf(id), me).find(
          (one) => one.key === key,
        )
        const { count = 0, reactedByMe = false, memberIds = [] } = found ?? {}
        const { icon, name } = looks[key]
        return {
          id: key,
          icon,
          label: t(name),
          count,
          pressed: reactedByMe,
          people: namesOf(memberIds, count),
        }
      }),
    }
  }
  return {
    toComment: (comment: RecordComment): WorkItemComment => ({
      ...toOne(comment),
      latest: comment.latestReplies?.map(toOne) ?? [],
    }),
    toUnsent: (one: UnsentComment): WorkItemComment => {
      const { key, message, reason } = one
      const text =
        reason === undefined
          ? t('recordCommentSending')
          : t('recordCommentUnsent')
      return {
        id: key,
        author: person(me),
        text: message.text,
        files: message.files,
        edited: false,
        time: { text, full: text },
        delivery:
          reason === undefined
            ? { state: 'sending', text }
            : {
                state: 'failed',
                text: reason,
                actions: [
                  {
                    label: t('recordCommentDiscard'),
                    onSelect: () => {
                      discard(one)
                    },
                  },
                  {
                    label: t('drawerRetry'),
                    onSelect: () => {
                      retry(one)
                    },
                  },
                ],
              },
      }
    },
  }
}
