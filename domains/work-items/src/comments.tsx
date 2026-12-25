import { CommentComposer, type ComposerMessage } from '@aster/editor'
import { useMessages } from '@aster/i18n/work-items'
import { MarkdownText } from '@aster/markdown'
import {
  ActivityFeed,
  AgentAvatar,
  Avatar,
  Menu,
  MenuItem,
  type ActivityEntry,
  type Delivery,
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
  focusRequest,
}: Pick<WorkItemDetail, 'mentions'> & {
  people: WorkItemPeople
  text: string
  // The comment that `text` corrects.
  sent?: string
  onTextChange: (text: string) => void
  onSend: (message: ComposerMessage) => void
  onCancel?: () => void
  focusRequest?: object
}) {
  const me = people.find(people.me)
  return (
    <CommentComposer
      text={text}
      sent={sent}
      onTextChange={onTextChange}
      onSend={onSend}
      onCancel={onCancel}
      focusRequest={focusRequest}
      candidates={mentions}
      avatar={me && <PersonAvatar person={me} />}
      labels={useComposerLabels(onCancel !== undefined)}
    />
  )
}

type Correction =
  | {
      readonly state: 'open'
      readonly text: string
      // The caret goes into the editor when a person opens it.
      readonly focusRequest: object
    }
  | { readonly state: 'sending'; readonly message: ComposerMessage }
  | {
      readonly state: 'refused'
      readonly message: ComposerMessage
      readonly reason: string
    }

// The texts that this person corrects. Like a new comment, a correction shows at once
// and keeps its place and its text when the server refuses it.
export function useCorrections(
  onCorrect: WorkItemDetail['onCorrect'],
  // What stands there while one is on its way.
  sending: string,
) {
  const t = useMessages()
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
  function open(id: string, text: string) {
    put(id, { state: 'open', text, focusRequest: {} })
  }
  async function send(id: string, message: ComposerMessage) {
    put(id, { state: 'sending', message })
    const reason = await onCorrect?.(id, message)
    if (reason === undefined) end(id)
    else put(id, { state: 'refused', message, reason })
  }
  function deliveryOf(id: string): Delivery | undefined {
    const correction = all.get(id)
    switch (correction?.state) {
      case undefined:
      case 'open':
        return
      case 'sending':
        return { state: 'sending', text: sending }
      case 'refused': {
        const { message, reason } = correction
        return {
          state: 'failed',
          text: reason,
          actions: [
            {
              label: t('recordCommentDiscard'),
              onSelect: () => {
                end(id)
              },
            },
            {
              label: t('activityEdit'),
              onSelect: () => {
                open(id, message.text)
              },
            },
            {
              label: t('drawerRetry'),
              onSelect: () => {
                void send(id, message)
              },
            },
          ],
        }
      }
    }
  }
  return {
    // The draft of a text that somebody writes at the moment.
    draftOf: (id: string) => {
      const correction = all.get(id)
      return correction?.state === 'open' ? correction : undefined
    },
    // The text that the server does not have yet.
    sentOf: (id: string) => {
      const correction = all.get(id)
      return correction && correction.state !== 'open'
        ? correction.message.text
        : undefined
    },
    deliveryOf,
    end,
    open,
    // An editor that goes away reports its last text, also after the text was sent.
    write: (id: string, text: string) => {
      setAll((current) => {
        const correction = current.get(id)
        return correction?.state === 'open'
          ? new Map(current).set(id, { ...correction, text })
          : current
      })
    },
    send,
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
  function entry(comment: WorkItemComment): ActivityEntry {
    const { id, author, text } = comment
    const draft = corrections.draftOf(id)
    const delivery = corrections.deliveryOf(id) ?? comment.delivery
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
            text={corrections.sentOf(id) ?? text}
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
