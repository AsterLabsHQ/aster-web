import { CommentComposer, type ComposerMessage } from '@aster/editor'
import { useMessages } from '@aster/i18n'
import { MarkdownText } from '@aster/markdown'
import {
  ActivityFeed,
  AgentAvatar,
  Avatar,
  Button,
  ErrorMessage,
  Inline,
  Menu,
  MenuItem,
  Stack,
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
  detail: { activity = [], comments, earlier, emptyText, mentions, onCorrect },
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
      setEditing((current) => (current?.id === id ? undefined : current))
  }
  function mention(id: string) {
    const person = mentions.find((one) => one.id === id)
    return person && { name: person.name, agent: person.kind === 'agent' }
  }
  function entry(comment: WorkItemComment): ActivityEntry {
    const { id, author, text, unsent } = comment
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
          <Stack className="gap-2">
            <MarkdownText text={text} mention={mention} labels={markdown} />
            {unsent?.reason !== undefined && (
              <Inline className="items-center gap-2">
                <ErrorMessage>{unsent.reason}</ErrorMessage>
                <Button size="sm" onClick={unsent.onRetry}>
                  {t('drawerRetry')}
                </Button>
                <Button size="sm" variant="ghost" onClick={unsent.onDiscard}>
                  {t('recordCommentDiscard')}
                </Button>
              </Inline>
            )}
          </Stack>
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
        !unsent &&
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
  const entries = comments.map(entry)
  return (
    <ActivityFeed
      label={part === 'all' ? t('tabActivity') : t('tabComments')}
      entries={part === 'all' ? [...activity, ...entries] : entries}
      earlier={earlier}
      latestText={(count) => t('activityLatest', { count })}
      toText={t('activityTo')}
      emptyText={emptyText ?? t('activityEmpty')}
    />
  )
}
