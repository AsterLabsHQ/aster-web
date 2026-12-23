import { useLocale, useMessages } from '@aster/i18n'
import { useAnswer, type Answer } from '@aster/platform'
import {
  DrawerFooterBar,
  EmptyState,
  ItemBody,
  ItemPage,
  ItemSkeleton,
  PageHeader,
  isWeekend,
} from '@aster/ui'
import type { PersonChoice } from '@aster/view-query'
import { useLayoutEffect, useState, type ReactNode } from 'react'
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
import { recordReading, useRecordChanges } from './use-record'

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
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  const mentions = detail.members.map(toMention)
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
                // Nobody calls themselves.
                mentions={mentions.filter(({ id }) => id !== me)}
                people={people}
                text={feed.draft}
                onTextChange={feed.setDraft}
                onSend={feed.add}
              />
            </DrawerFooterBar>
          )
        }
      >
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
          <ItemBody>
            <ItemSkeleton label={title} workflow={false} />
          </ItemBody>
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
