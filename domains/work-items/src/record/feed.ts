import { useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import type { usePages } from '@aster/platform'
import type { CalendarDate } from '@aster/ui'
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

// The time up to which a list with more pages was read.
function readUpTo(more: Pages['more'], oldest: string | undefined) {
  if (!more) return
  return oldest === undefined ? Infinity : Date.parse(oldest)
}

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
  const { pages, unsent, ...comments } = useRecordComments(
    api,
    place,
    people.me,
  )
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
  const waiting = unsent.map(toUnsent)

  const events =
    history.answer.state === 'ready'
      ? history.answer.value.flatMap(({ items }) => items)
      : []
  const timeline = mergeByTime<Entry>([
    {
      items: loaded.toReversed().map((comment) => ({
        at: Date.parse(comment.createdAt),
        item: { kind: 'comment', comment: toComment(comment) },
      })),
      from: readUpTo(pages.more, loaded.at(-1)?.createdAt),
    },
    {
      items: events.toReversed().flatMap((event) => {
        const item = lineOf(event)
        return item ? [{ at: Date.parse(event.occurredAt), item }] : []
      }),
      from: readUpTo(history.more, events.at(-1)?.occurredAt),
    },
  ])

  // The button above the first entry.
  function before(more: Pages['more'], label: string) {
    return (
      more && {
        label: more.failed ? t('recordEarlierFailed') : label,
        onSelect: more.onLoad,
        pending: more.busy ? t('placesLoading') : undefined,
      }
    )
  }
  // One button for every list that did not load, once no other is on its way.
  function again(lists: readonly Pages[]) {
    const answers = lists.map(({ answer }) => answer)
    if (answers.some(({ state }) => state === 'loading')) return
    return {
      label: t('drawerRetry'),
      onSelect: () => {
        for (const answer of answers)
          if (answer.state === 'failed') answer.onRetry()
      },
    }
  }
  function note(lists: readonly Pages[], failed: string, none: string) {
    if (lists.some(({ answer }) => answer.state === 'loading'))
      return t('placesLoading')
    if (lists.some(({ answer }) => answer.state === 'failed')) return failed
    return lists.some(({ more }) => more) ? t('recordEarlierOnly') : none
  }
  const lists = [pages, history]
  const complete = lists.every(({ answer }) => answer.state === 'ready')

  return {
    draft: comments.draft,
    setDraft: comments.setDraft,
    add: comments.add,
    refreshHistory: history.refresh,
    detail: {
      comments: [...loaded.toReversed().map(toComment), ...waiting],
      earlier:
        pages.answer.state === 'ready'
          ? before(pages.more, t('recordEarlier'))
          : again([pages]),
      emptyText: note(
        [pages],
        t('recordCommentsFailed'),
        t('recordCommentsNone'),
      ),
      activity: {
        // Half of it would look like all of it.
        entries: complete
          ? [
              ...timeline.items,
              ...waiting.map((comment) => ({
                kind: 'comment' as const,
                comment,
              })),
            ]
          : [],
        earlier: complete
          ? before(
              lists[timeline.behind ?? -1]?.more,
              t('recordEarlierActivity'),
            )
          : again(lists),
        emptyText: note(lists, t('recordActivityFailed'), t('activityEmpty')),
      },
      onCorrect: readOnly ? undefined : comments.correct,
    },
  }
}
