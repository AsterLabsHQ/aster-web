import { useMessages } from '@aster/i18n/work-items'
import { usePages } from '@aster/platform'
import { Button, CommentThread, Inline, ReplyList } from '@aster/ui'
import {
  useCommentEntry,
  type CommentContext,
  type Talk,
} from '../comment-entry'
import { CommentForm } from '../comments'
import { useComposerFiles } from '../files/comment-files'
import type { WorkItemComment } from '../types'
import type { RecordComments } from './api'
import { useCommentTexts } from './comment-texts'
import type { RecordFeed } from './feed'

type ThreadProps = {
  readonly root: WorkItemComment
  readonly source: RecordFeed
  readonly context: CommentContext
  readonly talk: Talk
}

// All replies. They load while somebody looks at them.
function AllReplies({ root, source, context, talk }: ThreadProps) {
  const t = useMessages()
  const { comments } = source
  const { toComment, toUnsent } = useCommentTexts(source)
  const entry = useCommentEntry(context, talk)
  const { answer, more } = usePages<RecordComments>(comments.repliesOf(root.id))
  // The newest ones stay in place while the others are on their way.
  const loaded =
    answer.state === 'ready'
      ? answer.value.flatMap(({ items }) => items).map(toComment)
      : (root.latest ?? [])
  const waiting = comments.unsent.filter(({ parent }) => parent === root.id)
  return (
    <ReplyList
      label={t('commentReplies')}
      replies={[
        ...loaded,
        ...(source.readOnly ? [] : waiting.map(toUnsent)),
      ].map(entry)}
      note={
        answer.state === 'loading'
          ? t('placesLoading')
          : answer.state === 'failed'
            ? t('commentRepliesFailed')
            : undefined
      }
      more={
        answer.state === 'failed'
          ? { label: t('drawerRetry'), onSelect: answer.onRetry }
          : more && {
              label: more.failed ? t('recordEarlierFailed') : t('commentMore'),
              onSelect: more.onLoad,
              pending: more.busy ? t('placesLoading') : undefined,
            }
      }
    />
  )
}

// The newest replies came with the comment.
function LatestReplies({ root, source, context, talk }: ThreadProps) {
  const t = useMessages()
  const { toUnsent } = useCommentTexts(source)
  const entry = useCommentEntry(context, talk)
  const waiting = source.comments.unsent.filter(
    ({ parent }) => parent === root.id,
  )
  return (
    <ReplyList
      label={t('commentReplies')}
      replies={[
        ...(root.latest ?? []),
        ...(source.readOnly ? [] : waiting.map(toUnsent)),
      ].map(entry)}
    />
  )
}

export function RecordThread({ root, source, context, talk }: ThreadProps) {
  const t = useMessages()
  const { threads, unsent, desk, add } = source.comments
  const files = useComposerFiles(desk, root.id)
  const { open, draft, focusRequest } = threads.of(root.id)
  const count = root.replies ?? 0
  // A thread that shows everything has nothing to open.
  const more = count > (root.latest ?? []).length
  const Replies = more && open ? AllReplies : LatestReplies
  const answered = count > 0 || unsent.some(({ parent }) => parent === root.id)
  const writing = draft !== undefined && !source.readOnly
  if (!answered && !writing) return null
  return (
    <CommentThread
      label={more ? t('commentReplyCount', { count }) : undefined}
      open={open}
      onOpenChange={(next) => {
        threads.setOpen(root.id, next)
      }}
    >
      {answered && (
        <Replies root={root} source={source} context={context} talk={talk} />
      )}
      {writing ? (
        <CommentForm
          answers
          mentions={context.detail.mentions.filter(
            ({ id }) => id !== context.people.me,
          )}
          people={context.people}
          text={draft}
          files={files}
          focusRequest={focusRequest}
          onTextChange={(next) => {
            threads.write(root.id, next)
          }}
          onSend={(message) => {
            add(message, root.id)
          }}
          onCancel={() => {
            desk.clear(root.id)
            threads.end(root.id)
          }}
        />
      ) : (
        !source.readOnly &&
        root.deleted !== true && (
          <Inline>
            <Button
              variant="ghost"
              size="sm"
              icon="Reply"
              onClick={() => {
                threads.answer(root.id)
              }}
            >
              {t('commentReply')}
            </Button>
          </Inline>
        )
      )}
    </CommentThread>
  )
}
