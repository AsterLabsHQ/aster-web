import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { usePages } from '@aster/platform'
import {
  Button,
  diffDays,
  EmptyState,
  formatCalendarDate,
  GroupedLinkList,
  isWeekend,
  ListTools,
  LoadMore,
  PageHeader,
  parseCalendarDate,
  PlaceSkeleton,
  RangeControl,
  useListFocus,
  type NavTarget,
} from '@aster/ui'
import { Clock } from '@aster/ui/icons'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { chartPeriods, movePeriod, type ChartPeriod } from '../chart-period'
import { useDateLabels, useDateTexts } from '../dates'
import type { RecordPlace } from '../record/api'
import type { OpenedWork } from '../record/opened'
import type { MyTimeApi, TimeEntry } from './api'
import { entryGroups } from './rows'
import { TimeSummary } from './summary'

type MyTimePageProps = {
  readonly api: MyTimeApi
  readonly onTitle: (title: string) => void
  // `undefined`: the address of the item is not known.
  readonly linkTo: (place: RecordPlace) => NavTarget | undefined
  readonly work: NavTarget
  readonly renderItem: (opened: OpenedWork) => ReactNode
}

// The server answers for a year at most.
const mostDays = 366

// What the member logged on all items, day by day.
export function MyTimePage({
  api,
  onTitle,
  linkTo,
  work,
  renderItem,
}: MyTimePageProps) {
  const t = useMessages()
  const labels = useDateLabels(useLocale())
  const title = t('myTimeTitle')
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  const [today] = useState(currentDay)
  const { date, range } = useDateTexts(today)
  const [week, , month] = chartPeriods(today, labels.weekStartsOn)
  const [chosen, setChosen] = useState<ChartPeriod>()
  const period = chosen ?? week
  const startDate = formatCalendarDate(period.start)
  const endDate = formatCalendarDate(period.end)
  const { answer, more, refresh, refreshing, stale } = usePages({
    kind: 'window',
    name: ['my-time', startDate, endDate],
    staleTime: 0,
    read: (cursor, signal) =>
      api.list(
        { startDate, endDate, ...(cursor !== undefined && { cursor }) },
        signal,
      ),
  })
  function readAgain() {
    void refresh()
  }
  const { ref, attach } = useListFocus()
  const [opened, setOpened] = useState<{
    readonly id: string
    readonly place: RecordPlace
    readonly open: boolean
    readonly focus: object
  }>()
  function linkOf({ id, projectId, recordId }: TimeEntry) {
    const place = { projectId, recordId }
    const to = linkTo(place)
    return (
      to && {
        href: to.href,
        onFollow: () => {
          setOpened({ id, place, open: true, focus: {} })
        },
      }
    )
  }
  const overview = answer.state === 'ready' ? answer.value.at(-1) : undefined
  return (
    <>
      <PageHeader
        title={title}
        mark={<Clock />}
        actions={
          <Button variant="ghost" onClick={work.onFollow}>
            {t('shellWork')}
          </Button>
        }
      />
      <ListTools>
        <RangeControl
          label={t('chartPeriod')}
          placeholder={t('chartWeek')}
          previousLabel={t('chartPrevious')}
          nextLabel={t('chartNext')}
          clearLabel={chosen && t('chartWeek')}
          formatRange={(start, end) =>
            range(parseCalendarDate(start), parseCalendarDate(end))
          }
          dates={{ ...labels, today, calendar: { isNonWorking: isWeekend } }}
          presets={{
            label: t('chartPresets'),
            items: [
              { ...week, label: t('chartWeek') },
              { ...month, label: t('chartMonth') },
            ],
          }}
          value={period}
          onChange={setChosen}
          onStep={(steps) => {
            setChosen(movePeriod(period, steps))
          }}
          refuse={(start, end) =>
            diffDays(start, end) >= mostDays
              ? t('myTimeTooLong', { count: mostDays })
              : undefined
          }
        />
      </ListTools>
      {answer.state === 'loading' && (
        <PlaceSkeleton label={t('placesLoading')} />
      )}
      {answer.state === 'failed' && (
        <EmptyState
          level={2}
          icon="CircleAlert"
          title={t('workTimeFailed')}
          description={t('invitationFailedDetail')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      )}
      {answer.state === 'ready' && overview && (
        <GroupedLinkList
          opened={opened?.id}
          focusRef={attach}
          groups={entryGroups(t, answer.value, date, linkOf)}
          header={<TimeSummary overview={overview} today={today} date={date} />}
          footer={
            overview.totalActualMinutes === 0 && !stale ? (
              <EmptyState
                level={2}
                icon="Clock"
                title={t('myTimeEmpty')}
                description={t('myTimeEmptyDetail')}
              />
            ) : (
              <LoadMore
                // A failed refresh needs another reading from the start.
                more={
                  stale
                    ? { busy: refreshing, failed: true, onLoad: readAgain }
                    : more
                }
                labels={{
                  load: t('inboxMore'),
                  failed: t(stale ? 'mineRefreshFailed' : 'inboxMoreFailed'),
                  all: t('inboxMoreAll'),
                }}
              />
            )
          }
        />
      )}
      {opened &&
        renderItem({
          place: opened.place,
          open: opened.open,
          focusRequest: opened.focus,
          returnFocus: ref,
          onClose: () => {
            setOpened({ ...opened, open: false })
            // Time can be logged in the drawer without a change of the item.
            readAgain()
          },
          onChanged: readAgain,
        })}
    </>
  )
}
