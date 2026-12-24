import { currentDay, useLocale, useMessages } from '@aster/i18n'
import {
  DrawerFooterBar,
  EmptyState,
  isWeekend,
  type EmptyStateProps,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import { CommentForm } from '../comments'
import { WorkItemContent } from '../content'
import { useSaves } from '../use-saves'
import type {
  RecordDetail,
  RecordPlace,
  RecordsApi,
  RecordType,
  WorkTimeContext,
} from './api'
import { applyPatch, describeRecord } from './definition'
import { useRecordFeed } from './feed'
import { peopleOf, toMention } from './members'
import { useRecordChanges } from './use-record'

export type RecordContext = {
  readonly api: RecordsApi
  readonly place: RecordPlace
  // This person may not change anything in the project.
  readonly readOnly: boolean
  // The member who is signed in.
  readonly me: string
  // The item has another value now.
  readonly onChanged?: (() => void) | undefined
  // Content of the work time tab, loaded on demand by the caller.
  readonly renderWorkTime?:
    ((context: WorkTimeContext) => ReactNode) | undefined
}

// What a page and a drawer show of one item. Give it the item as its key.
export function RecordContent({
  detail,
  type,
  context: { api, place, readOnly, me, onChanged, renderWorkTime },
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
  const tracksWorkTime =
    type.workTimeTracking !== 'disabled' && type.workTimeTracking !== 'node'
  const workTime =
    renderWorkTime && tracksWorkTime
      ? renderWorkTime({
          place,
          readOnly,
          me,
          teamSummary: type.teamWorkTime === true,
        })
      : undefined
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
        workTime={workTime}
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
