import { CommentComposer, type ComposerMessage } from '@aster/editor'
import { useMessages } from '@aster/i18n'
import { MarkdownText } from '@aster/markdown'
import {
  ActivityFeed,
  AgentAvatar,
  Avatar,
  Menu,
  MenuItem,
  type ActivityEntry,
} from '@aster/ui'
import type { PersonChoice } from '@aster/view-query'
import { useState } from 'react'
import { useComposerLabels } from './composer-labels'
import type { WorkItemComment, WorkItemDetail, WorkItemPeople } from './types'

export function PersonAvatar({ person }: { person: PersonChoice }) {
  return person.agent === true ? (
    <AgentAvatar name={person.label} decorative />
  ) : (
    <Avatar
      memberId={person.id}
      name={person.label}
      src={person.src}
      decorative
    />
  )
}

export function CommentForm({
  mentions,
  people,
  text,
  onTextChange,
  onSend,
  onCancel,
}: Pick<WorkItemDetail, 'mentions'> & {
  people: WorkItemPeople
  text: string
  onTextChange: (text: string) => void
  onSend: (message: ComposerMessage) => void
  onCancel?: () => void
}) {
  const me = people.find(people.me)
  return (
    <CommentComposer
      text={text}
      onTextChange={onTextChange}
      onSend={onSend}
      onCancel={onCancel}
      candidates={mentions}
      avatar={me && <PersonAvatar person={me} />}
      labels={useComposerLabels(onCancel !== undefined)}
    />
  )
}

export function Feed({
  detail: { activity, comments, earlier, emptyText, mentions, onCorrect },
  people,
  part,
}: {
  detail: Pick<
    WorkItemDetail,
    'activity' | 'comments' | 'earlier' | 'emptyText' | 'mentions' | 'onCorrect'
  >
  people: WorkItemPeople
  part: 'all' | 'comments'
}) {
  const t = useMessages()
  const [editing, setEditing] = useState<{ id: string; draft: string }>()
  const { markdown } = useComposerLabels(false)
  async function correct(id: string, message: ComposerMessage) {
    // A refused text stays in its editor.
    if ((await onCorrect?.(id, message)) === undefined)
      setEditing((current) =>
        // What the person wrote meanwhile stays.
        current?.id === id && current.draft === message.text
          ? undefined
          : current,
      )
  }
  function mention(id: string) {
    const person = mentions.find((one) => one.id === id)
    return person && { name: person.name, agent: person.kind === 'agent' }
  }
  function entry(comment: WorkItemComment): ActivityEntry {
    const { id, author, text, delivery } = comment
    const draft = editing?.id === id ? editing.draft : undefined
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
          <MarkdownText text={text} mention={mention} labels={markdown} />
        ) : (
          <CommentForm
            mentions={mentions}
            people={people}
            text={draft}
            onTextChange={(next) => {
              setEditing({ id, draft: next })
            }}
            onSend={(message) => {
              void correct(id, message)
            }}
            onCancel={() => {
              setEditing(undefined)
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
                setEditing({ id, draft: text })
              }}
            >
              {t('activityEdit')}
            </MenuItem>
          </Menu>
        ),
    }
  }
  const shown =
    part === 'all' && activity
      ? {
          ...activity,
          entries: activity.entries.map((one) =>
            one.kind === 'comment' ? entry(one.comment) : one,
          ),
        }
      : { entries: comments.map(entry), earlier, emptyText }
  return (
    <ActivityFeed
      label={part === 'all' ? t('tabActivity') : t('tabComments')}
      entries={shown.entries}
      earlier={shown.earlier}
      latestText={(count) => t('activityLatest', { count })}
      toText={t('activityTo')}
      emptyText={shown.emptyText ?? t('activityEmpty')}
    />
  )
}
