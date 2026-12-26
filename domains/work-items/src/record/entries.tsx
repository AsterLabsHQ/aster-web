import { useMessages } from '@aster/i18n/work-items'
import { ConfirmDialog } from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type { CommentContext, Talk } from '../comment-entry'
import { OpenedFile } from '../files/opened-file'
import type { WorkItemComment } from '../types'
import type { ReactionKey } from './api'
import { reactionKeys } from './comment-pages'
import { useRecordFeed, type RecordFeed } from './feed'
import { RecordThread } from './thread'

type Removal = {
  readonly comment: WorkItemComment
  readonly open: boolean
  readonly pending?: boolean
  readonly error?: string | undefined
}

const isReaction = (id: string): id is ReactionKey =>
  reactionKeys.some((key) => key === id)

// What people say about an item of a project, and what they can do with it.
export function RecordEntries({
  context,
  source,
  children,
}: {
  context: CommentContext
  source: RecordFeed
  children: (lines: ReturnType<typeof useRecordFeed>, talk: Talk) => ReactNode
}) {
  const t = useMessages()
  const lines = useRecordFeed(source)
  const [removal, setRemoval] = useState<Removal>()
  const { comments, readOnly } = source
  function react(comment: string, reaction: string, on: boolean) {
    if (isReaction(reaction)) comments.react(comment, reaction, on)
  }
  function removerOf(comment: WorkItemComment) {
    const allowed = comment.actions?.includes('delete') ?? false
    if (readOnly || !allowed) return
    return () => {
      setRemoval({ comment, open: true })
    }
  }
  function close() {
    setRemoval((current) => current && { ...current, open: false })
  }
  async function remove({ id }: WorkItemComment) {
    setRemoval((current) => current && { ...current, pending: true })
    const error = await comments
      .remove(id)
      .catch(() => t('recordCommentNotDeleted'))
    setRemoval(
      (current) =>
        current && {
          ...current,
          open: error !== undefined,
          pending: false,
          error,
        },
    )
  }
  const talk: Talk = {
    onReact: readOnly ? undefined : react,
    onAnswer: undefined,
    onDelete: removerOf,
    onOpenFile: comments.viewer.open,
  }
  return (
    <>
      {children(lines, {
        ...talk,
        onAnswer: readOnly ? undefined : comments.threads.answer,
        thread: (comment) =>
          !comment.delivery && (
            <RecordThread
              root={comment}
              source={source}
              context={context}
              talk={talk}
            />
          ),
      })}
      {removal && (
        <ConfirmDialog
          tone="destructive"
          open={removal.open}
          onOpenChange={close}
          onClosed={() => {
            setRemoval(undefined)
          }}
          title={t('commentDeleteTitle')}
          description={
            (removal.comment.replies ?? 0) > 0
              ? t('commentDeleteReplies')
              : t('commentDeleteDetail')
          }
          confirmLabel={t('commentDelete')}
          cancelLabel={t('stepCancel')}
          pending={removal.pending === true ? t('gridSaving') : undefined}
          error={removal.error}
          onConfirm={() => {
            void remove(removal.comment)
          }}
        />
      )}
      <OpenedFile viewer={comments.viewer} />
    </>
  )
}
