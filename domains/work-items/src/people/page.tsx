import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { useAnswer } from '@aster/platform'
import {
  EmptyState,
  formatCalendarDate,
  PageHeader,
  PlaceSkeleton,
  useListFocus,
  ViewFrame,
  type DetailDrawerProps,
} from '@aster/ui'
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { aroundToday } from '../chart-period'
import { useDateLabels } from '../dates'
import { PartLoader } from '../part-loader'
import type { RecordPlace } from '../record/api'
import {
  mostPeople,
  mostText,
  type SpaceMember,
  type WorkloadApi,
  type WorkloadItem,
  type WorkloadQuestion,
} from './api'
import type { PeopleChartContext } from './chart-context'
import { peopleChart } from './chart-part'
import { calendarOf, lanesOf } from './lanes'
import { PeopleToolbar, type PeopleFilter } from './toolbar'
import { useMore, useWorkload } from './use-workload'

export type OpenedWork = {
  // The place stays while the drawer slides out.
  readonly open: boolean
  readonly place: RecordPlace
  readonly onClose: () => void
  readonly onChanged: () => void
} & Pick<DetailDrawerProps, 'focusRequest' | 'returnFocus'>

export type PeopleSchedulePageProps = {
  readonly api: WorkloadApi
  readonly spaceId: string
  readonly sidebarButton?: ReactNode
  readonly onTitle: (title: string) => void
  // The drawer of an item, with what it needs of its project.
  readonly renderItem: (opened: OpenedWork) => ReactNode
}

type Chart = Pick<PeopleChartContext, 'scale' | 'period'>

function Schedule({
  members,
  page: { api, spaceId, renderItem },
}: {
  members: readonly SpaceMember[]
  page: PeopleSchedulePageProps
}) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const { weekStartsOn } = useDateLabels(locale)
  const focus = useListFocus()
  const [filter, setFilter] = useState<PeopleFilter>({
    people: [],
    search: '',
    onlyScheduled: false,
    order: 'allocated_minutes_desc',
  })
  const [chart, setChart] = useState<Chart>({
    scale: 'week',
    period: undefined,
  })
  const [reach, setReach] = useState(0)
  const [listing, setListing] = useState(false)
  const [opened, setOpened] = useState<{
    readonly place: RecordPlace
    readonly open: boolean
    readonly focus: object
  }>()
  // Somebody may have left the space since the choice.
  const picked = members.filter(({ id }) => filter.people.includes(id))
  const chosen = picked.length > 0 ? picked : members.slice(0, mostPeople)
  const shown = chart.period ?? aroundToday(today, weekStartsOn, chart.scale)
  const question: WorkloadQuestion = {
    memberIds: chosen.map(({ id }) => id),
    dateRange: {
      startDate: formatCalendarDate(shown.start),
      endDate: formatCalendarDate(shown.end),
    },
    search: filter.search.trim().slice(0, mostText),
    onlyScheduled: filter.onlyScheduled,
    order: filter.order,
  }
  const workload = useWorkload(api, spaceId, question)
  const { result, busy, more, complete, refresh } = workload
  // Without a filter also the people without work belong to the answer.
  const everybody =
    complete && question.search === '' && !question.onlyScheduled
  const lanes = lanesOf(result?.pages ?? [], everybody ? chosen : [])
  useMore(more, listing || reach >= lanes.length)
  function open({ projectId, recordId }: WorkloadItem) {
    setOpened({ place: { projectId, recordId }, open: true, focus: {} })
  }
  function retry() {
    void refresh()
  }
  function change(next: Partial<PeopleFilter>) {
    setFilter((current) => ({ ...current, ...next }))
  }
  const { search, onlyScheduled, order, memberIds } =
    result?.question ?? question
  return (
    <>
      <ViewFrame
        fill
        toolbar={
          <PeopleToolbar
            members={members}
            filter={filter}
            onFilterChange={change}
            busy={busy && result !== undefined}
            onRetry={workload.failed ? retry : undefined}
            lanes={lanes}
            complete={complete}
            open={listing}
            onOpenChange={setListing}
            onOpen={open}
          />
        }
      >
        {workload.onRetry ? (
          <EmptyState
            level={2}
            icon="CircleAlert"
            title={t('peopleFailed')}
            description={t('invitationFailedDetail')}
            action={{ label: t('drawerRetry'), onClick: workload.onRetry }}
          />
        ) : (
          <PartLoader
            part={peopleChart}
            context={{
              locale,
              today,
              calendar: calendarOf(result?.pages[0]?.days),
              lanes,
              rowCount: result
                ? lanes.length + (complete ? 0 : 1)
                : chosen.length,
              resultKey: JSON.stringify([
                search,
                onlyScheduled,
                order,
                memberIds,
              ]),
              revision: result?.revision ?? 0,
              scale: chart.scale,
              period: chart.period,
              shown,
              onChartChange: (next) => {
                setChart((current) => ({ ...current, ...next }))
              },
              onReach: setReach,
              onOpen: open,
              focusRef: focus.attach,
            }}
          />
        )}
      </ViewFrame>
      {opened &&
        renderItem({
          open: opened.open,
          place: opened.place,
          focusRequest: opened.focus,
          returnFocus: focus.ref,
          onClose: () => {
            setOpened({ ...opened, open: false })
          },
          onChanged: () => {
            void refresh()
          },
        })}
    </>
  )
}

// Who does what and when, over all projects of a space.
export function PeopleSchedulePage(props: PeopleSchedulePageProps) {
  const { api, spaceId, sidebarButton, onTitle } = props
  const t = useMessages()
  const title = t('timelinePeopleTitle')
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  useEffect(() => {
    // Together with the data. The loader below says when it failed.
    peopleChart.load().catch(() => undefined)
  }, [])
  const members = useAnswer({
    kind: 'metadata',
    name: ['space-members', spaceId],
    staleTime: 60_000,
    read: (signal) => api.listMembers(spaceId, signal),
    select: (all) => all,
  })
  function content() {
    if (members.state === 'loading')
      return <PlaceSkeleton label={t('placesLoading')} />
    if (members.state === 'failed')
      return (
        <EmptyState
          level={2}
          icon="CircleAlert"
          title={t('peopleFailed')}
          description={t('invitationFailedDetail')}
          action={{ label: t('drawerRetry'), onClick: members.onRetry }}
        />
      )
    return members.value.length === 0 ? (
      <EmptyState level={2} icon="User" title={t('peopleNone')} />
    ) : (
      <Schedule members={members.value} page={props} />
    )
  }
  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      {content()}
    </>
  )
}
