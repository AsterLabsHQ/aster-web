import { useMessages } from '@aster/i18n/work-items'
import { MarkdownText } from '@aster/markdown'
import { ActivityFeed, Menu, MenuItem, type ActivityEntry } from '@aster/ui'
import { CommentForm, type useCorrections } from './comments'
import { useComposerLabels } from './composer-labels'
import { useRecordFeed, type RecordFeed } from './record/feed'
import type { WorkItemComment, WorkItemDetail, WorkItemPeople } from './types'

export type FeedDetail = Pick<WorkItemDetail, 'mentions' | 'onCorrect'> &
  (
    | Pick<WorkItemDetail, 'activity' | 'comments' | 'earlier' | 'emptyText'>
    | { readonly recordFeed: RecordFeed }
  )
type Context = {
  readonly detail: FeedDetail
  readonly corrections: ReturnType<typeof useCorrections>
  readonly people: WorkItemPeople
  readonly activity: boolean
}
function RecordEntries({
  context,
  source,
}: {
  context: Context
  source: RecordFeed
}) {
  const lines = useRecordFeed(source)
  return (
    <Feed
      detail={{ ...context.detail, ...lines }}
      corrections={context.corrections}
      people={context.people}
      includeHistory={context.activity}
    />
  )
}
export function FeedView({ context }: { context: Context }) {
  const { detail, corrections, people, activity } = context
  if ('recordFeed' in detail)
    return <RecordEntries context={context} source={detail.recordFeed} />
  return (
    <Feed
      detail={detail}
      corrections={corrections}
      people={people}
      includeHistory={activity}
    />
  )
}
function Feed({
  detail: { activity, comments, earlier, emptyText, mentions, onCorrect },
  corrections,
  people,
  includeHistory,
}: {
  detail: Pick<
    WorkItemDetail,
    'activity' | 'comments' | 'earlier' | 'emptyText' | 'mentions' | 'onCorrect'
  >
  corrections: ReturnType<typeof useCorrections>
  people: WorkItemPeople
  includeHistory: boolean
}) {
  const t = useMessages()
  const { markdown } = useComposerLabels(false)
  function mention(id: string) {
    const person = mentions.find((one) => one.id === id)
    return person && { name: person.name, agent: person.kind === 'agent' }
  }
  function entry(comment: WorkItemComment): ActivityEntry {
    const { id, author, text } = comment
    const draft = onCorrect && corrections.draftOf(id)
    const delivery =
      (onCorrect && corrections.deliveryOf(id)) ?? comment.delivery
    const actions = t('activityCommentActions')
    return {
      kind: 'comment',
      id,
      actor: {
        kind: author.agent === true ? 'agent' : 'member',
        memberId: author.id,
        name: author.label,
        src: author.src,
      },
      time: comment.time,
      delivery,
      edited: comment.edited ? t('activityEdited') : undefined,
      body:
        draft === undefined ? (
          <MarkdownText
            text={(onCorrect && corrections.sentOf(id)) ?? text}
            mention={mention}
            labels={markdown}
          />
        ) : (
          <CommentForm
            mentions={mentions}
            people={people}
            text={draft.text}
            focusRequest={draft.focusRequest}
            sent={text}
            onTextChange={(next) => {
              corrections.write(id, next)
            }}
            onSend={(message) => {
              void corrections.send(id, message)
            }}
            onCancel={() => {
              corrections.end(id)
            }}
          />
        ),
      menu: onCorrect &&
        !delivery &&
        draft === undefined &&
        author.id === people.me && (
          <Menu
            label={actions}
            align="end"
            trigger={{ iconOnly: true, icon: 'Ellipsis', label: actions }}
          >
            <MenuItem
              icon="Pencil"
              onSelect={() => {
                corrections.open(id, text)
              }}
            >
              {t('activityEdit')}
            </MenuItem>
          </Menu>
        ),
    }
  }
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
