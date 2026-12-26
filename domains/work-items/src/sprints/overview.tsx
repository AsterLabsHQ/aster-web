import { currentDay } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useRefreshOf } from '@aster/platform'
import {
  Button,
  EmptyState,
  FactLine,
  GroupedLinkList,
  LoadMore,
  MetricCards,
  PlaceSkeleton,
  Tag,
  type FormDialogProps,
  type GroupedLinkListProps,
  type NavTarget,
} from '@aster/ui'
import { useState } from 'react'
import { useDateTexts } from '../dates'
import type { RecordPlace, RecordType } from '../record/api'
import { reportReading, type SprintReport, type SprintsApi } from './api'
import { Burndown } from './burndown-block'
import { MoveUnfinishedDialog } from './move-dialog'
import { itemGroups, totalsOf } from './rows'
import { stateHue, stateText, timeFacts } from './texts'

export type SprintOverviewProps = {
  readonly api: SprintsApi
  readonly place: RecordPlace
  readonly types: readonly RecordType[]
  // This person may not move items.
  readonly readOnly: boolean
  readonly linkTo: (recordId: string) => NavTarget
} & Pick<GroupedLinkListProps, 'opened' | 'focusRef'>

const rowsAtOnce = 100

// How a sprint goes: what came in and went out, what is done, and what is left.
export function SprintOverview(props: SprintOverviewProps) {
  const t = useMessages()
  const answer = useAnswer({
    ...reportReading(props.api, props.place),
    select: (report) => report,
  })
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        alert
        title={t('sprintFailed')}
        description={t('invitationFailedDetail')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  if (answer.value === null)
    return (
      <EmptyState
        level={2}
        icon="Rocket"
        title={t('sprintGone')}
        description={t('sprintGoneDetail')}
      />
    )
  return <Report context={props} report={answer.value} />
}

function Report({
  context: { api, place, types, readOnly, linkTo, opened, focusRef },
  report,
}: {
  context: SprintOverviewProps
  report: SprintReport
}) {
  const t = useMessages()
  const refreshOf = useRefreshOf()
  const [today] = useState(currentDay)
  const dates = useDateTexts(today)
  const [most, setMost] = useState(rowsAtOnce)
  const [moving, setMoving] = useState<{
    readonly open: boolean
    readonly returnFocus: FormDialogProps['returnFocus']
  }>()
  const { sprint, items, incomplete } = report
  function showMore() {
    setMost(most + rowsAtOnce)
  }
  const canMove =
    !readOnly && sprint.state !== 'completed' && incomplete.itemCount > 0
  return (
    <>
      <GroupedLinkList
        opened={opened}
        focusRef={focusRef}
        groups={itemGroups(t, items, most, types, linkTo)}
        header={
          <>
            <FactLine
              mark={
                <Tag hue={stateHue(sprint.state)}>
                  {stateText(t, sprint.state)}
                </Tag>
              }
              facts={timeFacts(t, sprint, today, dates)}
              action={
                canMove && (
                  <Button
                    variant="secondary"
                    icon="ArrowRight"
                    onClick={(event) => {
                      setMoving({
                        open: true,
                        returnFocus: { current: event.currentTarget },
                      })
                    }}
                  >
                    {t('sprintMove')}
                  </Button>
                )
              }
            />
            <MetricCards
              label={t('sprintNumbers')}
              cards={totalsOf(t, report)}
            />
            <Burndown report={report} dates={dates} />
          </>
        }
        footer={
          items.length === 0 ? (
            <EmptyState
              level={2}
              icon="ListTodo"
              title={t('sprintEmpty')}
              description={t('sprintEmptyDetail')}
            />
          ) : (
            <LoadMore
              more={
                items.length > most
                  ? { busy: false, failed: false, onLoad: showMore }
                  : undefined
              }
              labels={{
                load: t('inboxMore'),
                failed: t('inboxMoreFailed'),
                all: t('sprintItemsAll'),
              }}
            />
          )
        }
      />
      {moving && (
        <MoveUnfinishedDialog
          api={api}
          place={place}
          open={moving.open}
          returnFocus={moving.returnFocus}
          onMoved={() => refreshOf(reportReading(api, place))}
          onClose={() => {
            setMoving({ ...moving, open: false })
          }}
          onClosed={() => {
            setMoving(undefined)
          }}
        />
      )}
    </>
  )
}
