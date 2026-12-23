import type { ComposerMessage } from '@aster/editor'
import { useLocale, useMessages } from '@aster/i18n'
import { useAnswer, type Answer } from '@aster/platform'
import {
  DrawerFooterBar,
  EmptyState,
  ItemPage,
  ItemSkeleton,
  PageHeader,
  isWeekend,
} from '@aster/ui'
import type { PersonChoice } from '@aster/view-query'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { CommentForm } from '../comments'
import { WorkItemContent } from '../content'
import { currentDay, useMomentTexts } from '../moments'
import type { WorkItemComment, WorkItemPeople } from '../types'
import { useSaves } from '../use-saves'
import type {
  RecordComment,
  RecordDetail,
  RecordMember,
  RecordPlace,
  RecordsApi,
  RecordType,
} from './api'
import { applyPatch, describeRecord } from './definition'
import {
  recordReading,
  type UnsentComment,
  useRecordChanges,
  useRecordComments,
} from './use-record'

export type RecordPageProps = {
  readonly api: RecordsApi
  readonly place: RecordPlace
  readonly types: readonly RecordType[]
  // This person may not change anything in the project.
  readonly readOnly: boolean
  // The member who is signed in.
  readonly me: string
  readonly mark?: (typeId: string) => ReactNode
  readonly sidebarButton?: ReactNode
  readonly onTitle: (title: string) => void
  readonly onLeave: () => void
}

function toMention({ id, name }: RecordDetail['members'][number]) {
  return { id, name, kind: 'member' as const }
}

function same(first: string, second: string) {
  return first.toLocaleLowerCase() === second.toLocaleLowerCase()
}

function peopleOf(
  members: readonly RecordMember[],
  me: string,
): WorkItemPeople {
  const people = members.map(({ id, name }): PersonChoice => ({
    kind: 'person',
    id,
    label: name,
  }))
  return {
    me,
    find: (id) => people.find((person) => person.id === id),
    search: (query) => {
      const part = query.trim().toLocaleLowerCase()
      return Promise.resolve(
        people.filter(({ label }) => label.toLocaleLowerCase().includes(part)),
      )
    },
    resolve: (names) =>
      Promise.resolve(
        new Map(
          names.flatMap((name) => {
            const [person, other] = people.filter(({ label }) =>
              same(label, name),
            )
            return person && !other ? [[name, person] as const] : []
          }),
        ),
      ),
  }
}

function Content({
  detail,
  type,
  page: { api, place, readOnly, me, mark, sidebarButton, onTitle },
}: {
  detail: RecordDetail
  type: RecordType
  page: RecordPageProps
}) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const moment = useMomentTexts(today)
  const changes = useRecordChanges(api, place, type)
  const saves = useSaves(changes.save)
  const comments = useRecordComments(api, place)
  const described = describeRecord(
    detail,
    type,
    {
      owner: t('gridOwner'),
      schedule: t('gridSchedule'),
      estimate: t('gridEstimate'),
    },
    readOnly,
  )
  const item = changes.waiting.reduce(
    (current, { patch }) => applyPatch(current, patch),
    described.item,
  )
  const people = peopleOf(detail.members, me)
  const heading = item.key === '' ? type.name : item.key
  const title = [item.key, item.title].filter(Boolean).join(' ')
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  function toComment(comment: RecordComment): WorkItemComment {
    const { id, body, authorMemberId, createdAt, updatedAt } = comment
    const author =
      authorMemberId === undefined ? undefined : people.find(authorMemberId)
    return {
      id,
      author: author ?? {
        kind: 'person',
        id: authorMemberId ?? id,
        label: t('panelUnknownValue'),
      },
      text: body,
      edited: createdAt !== updatedAt,
      time: moment(new Date(createdAt)),
    }
  }
  const { answer, more } = comments.pages
  const loaded =
    answer.state === 'ready' ? answer.value.flatMap(({ items }) => items) : []
  const known = new Set(loaded.map(({ id }) => id))
  const mine = people.find(me) ?? {
    kind: 'person',
    id: me,
    label: t('panelUnknownValue'),
  }
  function toUnsent(one: UnsentComment): WorkItemComment {
    const text =
      one.reason === undefined
        ? t('recordCommentSending')
        : t('recordCommentUnsent')
    return {
      id: one.key,
      author: mine,
      text: one.message.text,
      edited: false,
      time: { text, full: text },
      delivery:
        one.reason === undefined
          ? { state: 'sending', text }
          : {
              state: 'failed',
              text: one.reason,
              actions: [
                {
                  label: t('recordCommentDiscard'),
                  onSelect: () => {
                    comments.discard(one.key)
                  },
                },
                {
                  label: t('drawerRetry'),
                  onSelect: () => {
                    comments.retry(one)
                  },
                },
              ],
            },
    }
  }
  // The newest last. A sent comment can be here before the list has it.
  const all = [
    ...loaded.toReversed(),
    ...comments.unsent.flatMap(({ sent }) =>
      sent && !known.has(sent.id) ? [sent] : [],
    ),
  ]
  const unsent = comments.unsent.filter(({ sent }) => !sent).map(toUnsent)
  async function correct(id: string, message: ComposerMessage) {
    const comment = all.find((one) => one.id === id)
    return comment && comments.correct(comment, message)
  }
  const mentions = detail.members.map(toMention)
  const earlier =
    answer.state === 'failed'
      ? { label: t('drawerRetry'), onSelect: answer.onRetry }
      : more && {
          label: t('recordEarlier'),
          onSelect: more.onLoad,
          pending: more.busy ? t('placesLoading') : undefined,
        }
  const emptyText =
    answer.state === 'ready'
      ? t('recordCommentsNone')
      : answer.state === 'failed'
        ? t('recordCommentsFailed')
        : t('placesLoading')
  return (
    <>
      <PageHeader
        title={heading}
        mark={mark?.(type.id)}
        sidebarButton={sidebarButton}
      />
      <ItemPage
        footer={
          !readOnly && (
            <DrawerFooterBar>
              <CommentForm
                mentions={mentions}
                people={people}
                text={comments.draft}
                onTextChange={comments.setDraft}
                onSend={(message) => {
                  comments.add(message)
                }}
              />
            </DrawerFooterBar>
          )
        }
      >
        <WorkItemContent
          kind={type.name}
          detail={{
            item,
            comments: [...all.map(toComment), ...unsent],
            earlier,
            emptyText,
            mentions,
            onCorrect: readOnly ? undefined : correct,
          }}
          page={{
            locale,
            today,
            calendar: { isNonWorking: isWeekend },
            schema: {
              statuses: described.statuses,
              fields: described.fields,
              roles: {},
              card: [],
              people,
            },
            saves,
            locked: described.readOnly,
          }}
        />
      </ItemPage>
    </>
  )
}

// One work item with the whole page, at an address of its own.
export function RecordPage(props: RecordPageProps) {
  const { api, place, types, sidebarButton, onTitle, onLeave } = props
  const t = useMessages()
  const answer: Answer<RecordDetail | null> = useAnswer({
    ...recordReading(api, place),
    select: (value) => value,
  })
  const detail = answer.state === 'ready' ? answer.value : undefined
  const type = types.find(({ id }) => id === detail?.record.typeId)
  const title =
    answer.state === 'loading'
      ? t('placesLoading')
      : answer.state === 'failed'
        ? t('recordNotLoaded')
        : t('recordGone')
  const shown = detail && type
  useLayoutEffect(() => {
    if (!shown) onTitle(title)
  }, [onTitle, shown, title])
  if (shown)
    return (
      <Content
        key={detail.record.id}
        detail={detail}
        type={type}
        page={props}
      />
    )
  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      {answer.state === 'loading' ? (
        <ItemPage>
          <ItemSkeleton label={title} />
        </ItemPage>
      ) : answer.state === 'failed' ? (
        <EmptyState
          level={2}
          icon="CircleAlert"
          title={title}
          description={t('invitationFailedDetail')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      ) : (
        <EmptyState
          level={2}
          icon="CircleHelp"
          title={t('placeGone')}
          description={t('placeGoneDetail')}
          action={{ label: t('recordProject'), onClick: onLeave }}
        />
      )}
    </>
  )
}
