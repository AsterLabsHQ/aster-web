import { useMessages } from '@aster/i18n/work-items'
import { ActivityFeed } from '@aster/ui'
import {
  useCommentEntry,
  type CommentContext,
  type Talk,
} from './comment-entry'
import { RecordEntries } from './record/entries'
import type { RecordFeed } from './record/feed'
import type { WorkItemDetail } from './types'

type FeedLines = Pick<
  WorkItemDetail,
  'activity' | 'comments' | 'earlier' | 'emptyText'
>
export type FeedDetail = Pick<WorkItemDetail, 'mentions' | 'onCorrect'> &
  (FeedLines | { readonly recordFeed: RecordFeed })

export function FeedView({
  context: { detail, corrections, people, activity },
}: {
  context: Omit<CommentContext, 'detail'> & {
    readonly detail: FeedDetail
    readonly activity: boolean
  }
}) {
  const context = { detail, corrections, people }
  if ('recordFeed' in detail)
    return (
      <RecordEntries context={context} source={detail.recordFeed}>
        {(lines, talk) => (
          <Feed
            lines={lines}
            context={context}
            talk={talk}
            includeHistory={activity}
          />
        )}
      </RecordEntries>
    )
  return <Feed lines={detail} context={context} includeHistory={activity} />
}

function Feed({
  lines: { activity, comments, earlier, emptyText },
  context,
  talk,
  includeHistory,
}: {
  lines: FeedLines
  context: CommentContext
  talk?: Talk
  includeHistory: boolean
}) {
  const t = useMessages()
  const entry = useCommentEntry(context, talk)
  const shown =
    includeHistory && activity
      ? {
          ...activity,
          entries: activity.entries.map((one) =>
            one.kind === 'comment' ? entry(one.comment) : one,
          ),
        }
      : { entries: comments.map(entry), earlier, emptyText }
  return (
    <ActivityFeed
      label={includeHistory ? t('tabActivity') : t('tabComments')}
      entries={shown.entries}
      earlier={shown.earlier}
      latestText={(count) => t('activityLatest', { count })}
      toText={t('activityTo')}
      emptyText={shown.emptyText ?? t('activityEmpty')}
    />
  )
}
