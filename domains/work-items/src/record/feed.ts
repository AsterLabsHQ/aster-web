import type { ComposerMessage } from '@aster/editor'
import { useMessages } from '@aster/i18n'
import type { usePages } from '@aster/platform'
import type { CalendarDate } from '@aster/ui'
import { useMomentTexts } from '../moments'
import type { WorkItemComment, WorkItemDetail, WorkItemPeople } from '../types'
import type {
  RecordComment,
  RecordDetail,
  RecordPlace,
  RecordsApi,
  RecordType,
} from './api'
import { mergeByTime } from './history'
import { useHistoryLines } from './history-lines'
import {
  useRecordComments,
  useRecordHistory,
  type UnsentComment,
} from './use-record'

type Entry = NonNullable<WorkItemDetail['activity']>['entries'][number]
type Pages = Pick<ReturnType<typeof usePages>, 'answer' | 'more'>

// The comments and the history of an item, as the feed shows them.
export function useRecordFeed({
  api,
  place,
  detail,
  type,
  people,
  today,
  readOnly,
}: {
  readonly api: RecordsApi
  readonly place: RecordPlace
  readonly detail: RecordDetail
  readonly type: RecordType
  readonly people: WorkItemPeople
  readonly today: CalendarDate
  readonly readOnly: boolean
}) {
  const t = useMessages()
  const moment = useMomentTexts(today)
  const lineOf = useHistoryLines({ detail, type, people, today, moment })
  const history = useRecordHistory(api, place)
  const { pages, unsent, ...comments } = useRecordComments(api, place)
  function person(id: string) {
    return (
      people.find(id) ?? {
        kind: 'person' as const,
        id,
        label: t('panelUnknownValue'),
      }
    )
  }
  function toComment(comment: RecordComment): WorkItemComment {
    const { id, body, authorMemberId, createdAt, updatedAt } = comment
    return {
      id,
      author: person(authorMemberId ?? id),
      text: body,
      edited: createdAt !== updatedAt,
      time: moment(new Date(createdAt)),
    }
  }
  function toUnsent(one: UnsentComment): WorkItemComment {
    const { key, message, reason } = one
    const text =
      reason === undefined
        ? t('recordCommentSending')
        : t('recordCommentUnsent')
    return {
      id: key,
      author: person(people.me),
      text: message.text,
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
                    comments.discard(key)
                  },
                },
                {
                  label: t('drawerRetry'),
                  onSelect: () => {
                    comments.retry(one)
                  },
                },
              ],
            },
    }
  }

  const loaded =
    pages.answer.state === 'ready'
      ? pages.answer.value.flatMap(({ items }) => items)
      : []
  const known = new Set(loaded.map(({ id }) => id))
  // The newest last. A sent comment can be here before the list has it.
  const all = [
    ...loaded.toReversed(),
    ...unsent.flatMap(({ sent }) =>
      sent && !known.has(sent.id) ? [sent] : [],
    ),
  ]
  const waiting = unsent.filter(({ sent }) => !sent).map(toUnsent)

  const events =
    history.answer.state === 'ready'
      ? history.answer.value.flatMap(({ items }) => items)
      : []
  const timeline = mergeByTime<Entry>([
    {
      items: all.map((comment) => ({
        at: Date.parse(comment.createdAt),
        item: { kind: 'comment', comment: toComment(comment) },
      })),
      from: pages.more && Date.parse(loaded.at(-1)?.createdAt ?? ''),
    },
    {
      items: events.toReversed().flatMap((event) => {
        const item = lineOf(event)
        return item ? [{ at: Date.parse(event.occurredAt), item }] : []
      }),
      from: history.more && Date.parse(events.at(-1)?.occurredAt ?? ''),
    },
  ])

  // The button above the first entry: it loads more, or tries again.
  function before({ answer, more }: Pages, label: string) {
    if (answer.state === 'failed')
      return { label: t('drawerRetry'), onSelect: answer.onRetry }
    return (
      more && {
        label,
        onSelect: more.onLoad,
        pending: more.busy ? t('placesLoading') : undefined,
      }
    )
  }
  const lists = [pages, history]
  const missing = lists.find(({ answer }) => answer.state !== 'ready')
  const next = missing ?? lists[timeline.behind ?? -1]

  async function correct(id: string, message: ComposerMessage) {
    const comment = all.find((one) => one.id === id)
    return comment && comments.correct(comment, message)
  }
  return {
    draft: comments.draft,
    setDraft: comments.setDraft,
    add: comments.add,
    refreshHistory: history.refresh,
    detail: {
      comments: [...all.map(toComment), ...waiting],
      earlier: before(pages, t('recordEarlier')),
      emptyText:
        pages.answer.state === 'ready'
          ? t('recordCommentsNone')
          : pages.answer.state === 'failed'
            ? t('recordCommentsFailed')
            : t('placesLoading'),
      activity: {
        // Half of it would look like all of it.
        entries: missing
          ? []
          : [
              ...timeline.items,
              ...waiting.map((comment) => ({
                kind: 'comment' as const,
                comment,
              })),
            ],
        earlier: next && before(next, t('recordEarlierActivity')),
        emptyText:
          missing?.answer.state === 'failed'
            ? t('recordActivityFailed')
            : missing
              ? t('placesLoading')
              : t('activityEmpty'),
      },
      onCorrect: readOnly ? undefined : correct,
    },
  }
}
