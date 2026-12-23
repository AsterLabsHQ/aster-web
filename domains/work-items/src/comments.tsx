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
  detail,
  people,
  text,
  onTextChange,
  onSend,
  onCancel,
}: {
  detail: WorkItemDetail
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
      candidates={detail.mentions}
      avatar={me && <PersonAvatar person={me} />}
      labels={useComposerLabels(onCancel !== undefined)}
    />
  )
}

export function Feed({
  detail,
  people,
  part,
}: {
  detail: WorkItemDetail
  people: WorkItemPeople
  part: 'all' | 'comments'
}) {
  const t = useMessages()
  const [editing, setEditing] = useState<{ id: string; draft: string }>()
  const { markdown } = useComposerLabels(false)
  function mention(id: string) {
    const person = detail.mentions.find((one) => one.id === id)
    return person && { name: person.name, agent: person.kind === 'agent' }
  }
  function entry(comment: WorkItemComment): ActivityEntry {
    const { id, author, text } = comment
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
      edited: comment.edited ? t('activityEdited') : undefined,
      body:
        draft === undefined ? (
          <MarkdownText text={text} mention={mention} labels={markdown} />
        ) : (
          <CommentForm
            detail={detail}
            people={people}
            text={draft}
            onTextChange={(next) => {
              setEditing({ id, draft: next })
            }}
            onSend={(message) => {
              detail.onCorrect(id, message)
              setEditing(undefined)
            }}
            onCancel={() => {
              setEditing(undefined)
            }}
          />
        ),
      menu: draft === undefined && author.id === people.me && (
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
  const comments = detail.comments.map(entry)
  return (
    <ActivityFeed
      label={part === 'all' ? t('tabActivity') : t('tabComments')}
      entries={part === 'all' ? [...detail.activity, ...comments] : comments}
      latestText={(count) => t('activityLatest', { count })}
      toText={t('activityTo')}
      emptyText={t('activityEmpty')}
    />
  )
}
