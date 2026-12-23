import {
  CommentComposer,
  type ComposerMessage,
  type MentionCandidate,
} from '@aster/editor'
import { useMessages } from '@aster/i18n/stories'
import { useComposerLabels } from '@aster/work-items'
import {
  ActivityFeed,
  Avatar,
  Menu,
  MenuItem,
  type ActivityEntry,
} from '@aster/ui'
import { useState } from 'react'
import { MarkdownBody } from './markdown-body'
import { people } from './people'

export type StoryComment = {
  readonly id: string
  readonly text: string
  readonly edited: boolean
}

function useCandidates(): readonly MentionCandidate[] {
  const t = useMessages()
  return people.map(({ id, name, kind, team }) => ({
    id,
    name: t(name),
    kind,
    detail: t(team),
  }))
}

export function CommentForm({
  text,
  onTextChange,
  onSend,
  onCancel,
}: {
  readonly text: string
  readonly onTextChange: (text: string) => void
  readonly onSend: (message: ComposerMessage) => void
  readonly onCancel?: () => void
}) {
  const t = useMessages()
  return (
    <CommentComposer
      text={text}
      onTextChange={onTextChange}
      onSend={onSend}
      onCancel={onCancel}
      candidates={useCandidates()}
      avatar={<Avatar memberId="leo" name={t('gridPersonB')} />}
      labels={useComposerLabels(onCancel !== undefined)}
    />
  )
}

export function CommentFeed({
  before,
  comments,
  onChange,
}: {
  readonly before: readonly ActivityEntry[]
  readonly comments: readonly StoryComment[]
  readonly onChange: (id: string, text: string) => void
}) {
  const t = useMessages()
  const [editing, setEditing] = useState<{
    readonly id: string
    readonly draft: string
  }>()
  function entry({ id, text, edited }: StoryComment): ActivityEntry {
    const draft = editing?.id === id ? editing.draft : undefined
    return {
      kind: 'comment',
      id,
      actor: { kind: 'member', memberId: 'leo', name: t('gridPersonB') },
      time: { text: t('activityJustNow'), full: t('activityFull12') },
      edited: edited ? t('activityEdited') : undefined,
      body:
        draft === undefined ? (
          <MarkdownBody text={text} />
        ) : (
          <CommentForm
            text={draft}
            onTextChange={(next) => {
              setEditing({ id, draft: next })
            }}
            onSend={(message) => {
              onChange(id, message.text)
              setEditing(undefined)
            }}
            onCancel={() => {
              setEditing(undefined)
            }}
          />
        ),
      menu: draft === undefined && (
        <Menu
          label={t('activityCommentActions')}
          align="end"
          trigger={{
            iconOnly: true,
            icon: 'Ellipsis',
            label: t('activityCommentActions'),
          }}
        >
          <MenuItem
            icon="Pencil"
            onSelect={() => {
              setEditing({ id, draft: text })
            }}
          >
            {t('activityEdit')}
          </MenuItem>
        </Menu>
      ),
    }
  }
  return (
    <ActivityFeed
      label={t('tabActivity')}
      entries={[...before, ...comments.map(entry)]}
      latestText={(count) => t('activityLatest', { count })}
      toText={t('activityTo')}
      emptyText={t('activityEmpty')}
    />
  )
}
