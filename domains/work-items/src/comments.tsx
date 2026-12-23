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
  sent,
  onTextChange,
  onSend,
  onCancel,
}: Pick<WorkItemDetail, 'mentions'> & {
  people: WorkItemPeople
  text: string
  // The comment that `text` corrects.
  sent?: string
  onTextChange: (text: string) => void
  onSend: (message: ComposerMessage) => void
  onCancel?: () => void
}) {
  const me = people.find(people.me)
  return (
    <CommentComposer
      text={text}
      sent={sent}
      onTextChange={onTextChange}
      onSend={onSend}
      onCancel={onCancel}
      candidates={mentions}
      avatar={me && <PersonAvatar person={me} />}
      labels={useComposerLabels(onCancel !== undefined)}
    />
  )
}

type Correction =
  | { readonly state: 'open'; readonly draft: string }
  | { readonly state: 'sending'; readonly message: ComposerMessage }
  | {
      readonly state: 'refused'
      readonly message: ComposerMessage
      readonly reason: string
    }

// The comments that this person corrects. Like a new comment, a correction shows at once
// and keeps its place and its text when the server refuses it.
export function useCorrections(onCorrect: WorkItemDetail['onCorrect']) {
  const [all, setAll] = useState<ReadonlyMap<string, Correction>>(new Map())
  function put(id: string, next: Correction) {
    setAll((current) => new Map(current).set(id, next))
  }
  function end(id: string) {
    setAll((current) => {
      const rest = new Map(current)
      rest.delete(id)
      return rest
    })
  }
  return {
    of: (id: string) => all.get(id),
    end,
    open: (id: string, draft: string) => {
      put(id, { state: 'open', draft })
    },
    // An editor that goes away reports its last text, also after the text was sent.
    write: (id: string, draft: string) => {
      setAll((current) =>
        current.get(id)?.state === 'open'
          ? new Map(current).set(id, { state: 'open', draft })
          : current,
      )
    },
    send: async (id: string, message: ComposerMessage) => {
      put(id, { state: 'sending', message })
      const reason = await onCorrect?.(id, message)
      if (reason === undefined) end(id)
      else put(id, { state: 'refused', message, reason })
    },
  }
}

export function Feed({
  detail: { activity, comments, earlier, emptyText, mentions, onCorrect },
  corrections,
  people,
  part,
}: {
  detail: Pick<
    WorkItemDetail,
    'activity' | 'comments' | 'earlier' | 'emptyText' | 'mentions' | 'onCorrect'
  >
  corrections: ReturnType<typeof useCorrections>
  people: WorkItemPeople
  part: 'all' | 'comments'
}) {
  const t = useMessages()
  const { markdown } = useComposerLabels(false)
  function mention(id: string) {
    const person = mentions.find((one) => one.id === id)
    return person && { name: person.name, agent: person.kind === 'agent' }
  }
  function deliveryOf(
    id: string,
    correction: Correction,
  ): WorkItemComment['delivery'] {
    switch (correction.state) {
      case 'open':
        return
      case 'sending':
        return { state: 'sending', text: t('recordCommentSending') }
      case 'refused': {
        const { message, reason } = correction
        return {
          state: 'failed',
          text: reason,
          actions: [
            {
              label: t('recordCommentDiscard'),
              onSelect: () => {
                corrections.end(id)
              },
            },
            {
              label: t('activityEdit'),
              onSelect: () => {
                corrections.open(id, message.text)
              },
            },
            {
              label: t('drawerRetry'),
              onSelect: () => {
                void corrections.send(id, message)
              },
            },
          ],
        }
      }
    }
  }
  function entry(comment: WorkItemComment): ActivityEntry {
    const { id, author, text } = comment
    const correction = corrections.of(id)
    const draft = correction?.state === 'open' ? correction.draft : undefined
    const delivery = correction ? deliveryOf(id, correction) : comment.delivery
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
            text={
              correction && correction.state !== 'open'
                ? correction.message.text
                : text
            }
            mention={mention}
            labels={markdown}
          />
        ) : (
          <CommentForm
            mentions={mentions}
            people={people}
            text={draft}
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
