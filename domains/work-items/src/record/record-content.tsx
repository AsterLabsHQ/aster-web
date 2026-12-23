import { useLocale, useMessages } from '@aster/i18n'
import {
  DrawerFooterBar,
  EmptyState,
  isWeekend,
  type EmptyStateProps,
} from '@aster/ui'
import type { PersonChoice } from '@aster/view-query'
import { useState, type ReactNode } from 'react'
import { CommentForm } from '../comments'
import { WorkItemContent } from '../content'
import { currentDay } from '../moments'
import type { WorkItemPeople } from '../types'
import { useSaves } from '../use-saves'
import type {
  RecordDetail,
  RecordMember,
  RecordPlace,
  RecordsApi,
  RecordType,
} from './api'
import { applyPatch, describeRecord } from './definition'
import { useRecordFeed } from './feed'
import { useRecordChanges } from './use-record'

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

export type RecordContext = {
  readonly api: RecordsApi
  readonly place: RecordPlace
  // This person may not change anything in the project.
  readonly readOnly: boolean
  // The member who is signed in.
  readonly me: string
  // The item has another value now.
  readonly onChanged?: (() => void) | undefined
}

// What a page and a drawer show of one item. Give it the item as its key.
export function RecordContent({
  detail,
  type,
  context: { api, place, readOnly, me, onChanged },
  children,
}: {
  detail: RecordDetail
  type: RecordType
  context: RecordContext
  children: (parts: {
    readonly heading: string
    readonly title: string
    readonly content: ReactNode
    readonly footer: ReactNode
  }) => ReactNode
}) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const people = peopleOf(detail.members, me)
  const feed = useRecordFeed({
    api,
    place,
    detail,
    type,
    people,
    today,
    readOnly,
  })
  function refreshHistory() {
    void feed.refreshHistory()
    onChanged?.()
  }
  const changes = useRecordChanges(api, place, type, refreshHistory)
  const saves = useSaves(changes.save)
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
  const heading = item.key === '' ? type.name : item.key
  const title = [item.key, item.title].filter(Boolean).join(' ')
  const mentions = detail.members.map(toMention)
  return children({
    heading,
    title,
    footer: !readOnly && (
      <DrawerFooterBar>
        <CommentForm
          // Nobody calls themselves.
          mentions={mentions.filter(({ id }) => id !== me)}
          people={people}
          text={feed.draft}
          onTextChange={feed.setDraft}
          onSend={feed.add}
        />
      </DrawerFooterBar>
    ),
    content: (
      <WorkItemContent
        kind={type.name}
        detail={{
          item,
          mentions,
          ...feed.detail,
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
    ),
  })
}

export function RecordFailed({ onRetry }: { onRetry: () => void }) {
  const t = useMessages()
  return (
    <EmptyState
      level={2}
      icon="CircleAlert"
      title={t('recordNotLoaded')}
      description={t('invitationFailedDetail')}
      action={{ label: t('drawerRetry'), onClick: onRetry }}
    />
  )
}

// It does not exist, or this person cannot see it. The server does not say which.
export function RecordGone({ action }: Pick<EmptyStateProps, 'action'>) {
  const t = useMessages()
  return (
    <EmptyState
      level={2}
      icon="CircleHelp"
      title={t('placeGone')}
      description={t('placeGoneDetail')}
      action={action}
    />
  )
}
