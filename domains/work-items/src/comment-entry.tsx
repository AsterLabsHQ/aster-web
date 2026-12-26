import { useMessages } from '@aster/i18n/work-items'
import { MarkdownText } from '@aster/markdown'
import {
  IconButton,
  Menu,
  MenuGroup,
  MenuItem,
  ReactionList,
  ReactionPicker,
  type ActivityComment,
} from '@aster/ui'
import type { ReactNode } from 'react'
import { CommentForm, type useCorrections } from './comments'
import type { RecordFile } from './files/api'
import { CommentFiles } from './files/comment-files'
import { useComposerLabels } from './composer-labels'
import type { WorkItemComment, WorkItemDetail, WorkItemPeople } from './types'

// What people do with a comment besides reading and correcting it. Each part is there only
// where this person may do it.
export type Talk = {
  readonly onReact?:
    ((comment: string, reaction: string, on: boolean) => void) | undefined
  readonly onAnswer?: ((comment: string) => void) | undefined
  readonly onOpenFile: (files: readonly RecordFile[], id: string) => void
  readonly onDelete: (comment: WorkItemComment) => (() => void) | undefined
  readonly thread?: ((comment: WorkItemComment) => ReactNode) | undefined
}

export type CommentContext = {
  readonly detail: Pick<WorkItemDetail, 'mentions' | 'onCorrect'>
  readonly corrections: ReturnType<typeof useCorrections>
  readonly people: WorkItemPeople
}

function CommentMenu({
  comment: { id, reactions = [] },
  talk,
  onEdit,
  onDelete,
}: {
  comment: WorkItemComment
  talk: Talk | undefined
  onEdit: (() => void) | undefined
  onDelete: (() => void) | undefined
}) {
  const t = useMessages()
  const label = t('activityCommentActions')
  const { onReact, onAnswer } = talk ?? {}
  return (
    <>
      {onReact && (
        <ReactionPicker
          label={t('reactionAdd')}
          choices={reactions}
          onReact={(reaction, on) => {
            onReact(id, reaction, on)
          }}
        />
      )}
      {onAnswer && (
        <IconButton
          icon="Reply"
          label={t('commentReply')}
          onClick={() => {
            onAnswer(id)
          }}
        />
      )}
      {(onEdit ?? onDelete) && (
        <Menu
          label={label}
          align="end"
          trigger={{ iconOnly: true, icon: 'Ellipsis', label }}
        >
          <MenuGroup>
            {onEdit && (
              <MenuItem icon="Pencil" onSelect={onEdit}>
                {t('activityEdit')}
              </MenuItem>
            )}
            {onDelete && (
              <MenuItem icon="Trash" tone="destructive" onSelect={onDelete}>
                {t('commentDelete')}
              </MenuItem>
            )}
          </MenuGroup>
        </Menu>
      )}
    </>
  )
}

// One comment as the feed shows it, whether it starts a thread or answers one.
export function useCommentEntry(
  { detail: { mentions, onCorrect }, corrections, people }: CommentContext,
  talk?: Talk,
) {
  const t = useMessages()
  const { markdown } = useComposerLabels(false)
  function mention(id: string) {
    const person = mentions.find((one) => one.id === id)
    return person && { name: person.name, agent: person.kind === 'agent' }
  }
  return (comment: WorkItemComment): ActivityComment => {
    const { id, author, text, time, files = [], deleted = false } = comment
    if (deleted)
      return {
        kind: 'comment',
        id,
        actor: { kind: 'nobody', name: t('commentDeleted') },
        time,
        body: null,
        thread: talk?.thread?.(comment),
      }
    const draft = onCorrect && corrections.draftOf(id)
    const delivery =
      (onCorrect && corrections.deliveryOf(id)) ?? comment.delivery
    const chosen = (comment.reactions ?? []).filter(({ count }) => count > 0)
    const onReact = talk?.onReact
    function edit() {
      corrections.open(id, text)
    }
    function react(reaction: string, on: boolean) {
      onReact?.(id, reaction, on)
    }
    const onEdit =
      onCorrect && comment.actions?.includes('update') === true
        ? edit
        : undefined
    const onDelete = talk?.onDelete(comment)
    const actions = talk?.onReact ?? talk?.onAnswer ?? onEdit ?? onDelete
    return {
      kind: 'comment',
      id,
      actor: {
        kind: author.agent === true ? 'agent' : 'member',
        memberId: author.id,
        name: author.label,
        src: author.src,
      },
      time,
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
      menu: actions && !delivery && draft === undefined && (
        <CommentMenu
          comment={comment}
          talk={talk}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ),
      files: files.length > 0 && (
        <CommentFiles
          files={files}
          // The server has none of them before it has the comment.
          onOpen={comment.delivery ? undefined : talk?.onOpenFile}
        />
      ),
      reactions: chosen.length > 0 && (
        <ReactionList
          label={t('reactions')}
          reactions={chosen.map((one) => ({
            ...one,
            count: t('badgeCount', { count: one.count }),
          }))}
          onReact={onReact && react}
        />
      ),
      thread: talk?.thread?.(comment),
    }
  }
}
