import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import {
  Button,
  EmptyState,
  GroupedLinkList,
  ListFilterChips,
  LoadMore,
  PageHeader,
  PlaceSkeleton,
  Switch,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  useListFocus,
  type NavTarget,
} from '@aster/ui'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { useDateLabels, useDateTexts } from '../dates'
import type { RecordPlace } from '../record/api'
import type { OpenedWork } from '../record/opened'
import type { HandlingState, MyWorkApi, WorkQuestion } from './api'
import { rowsOf } from './rows'
import { isHandlingState, stateFilters, toggled } from './states'
import { useMyWork } from './use-my-work'

type MyWorkPageProps = {
  readonly api: MyWorkApi
  readonly onTitle: (title: string) => void
  readonly linkTo: (
    spaceId: string,
    projectId: string,
    recordId: string,
  ) => NavTarget
  // What the member logged.
  readonly time: NavTarget
  readonly renderItem: (opened: OpenedWork) => ReactNode
}

const noStates: readonly HandlingState[] = []

export function MyWorkPage({
  api,
  onTitle,
  linkTo,
  time,
  renderItem,
}: MyWorkPageProps) {
  const t = useMessages()
  const title = t('shellWork')
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  const [question, setQuestion] = useState<WorkQuestion>({
    sort: 'dueDate',
    includeCompleted: false,
    handlingStates: noStates,
  })
  const [revision, setRevision] = useState(0)
  const { sort, includeCompleted, handlingStates } = question
  function ask(change: Partial<WorkQuestion>) {
    setQuestion({ ...question, ...change })
    setRevision(revision + 1)
  }
  const list = useMyWork(api, question, revision)
  const { ref, attach } = useListFocus()
  const [opened, setOpened] = useState<{
    readonly place: RecordPlace
    readonly open: boolean
    readonly focus: object
  }>()
  function open(place: RecordPlace) {
    setOpened({ place, open: true, focus: {} })
  }
  return (
    <Tabs
      variant="segmented"
      value={sort}
      onValueChange={(next) => {
        if (next === 'dueDate' || next === 'project') ask({ sort: next })
      }}
    >
      <PageHeader
        title={title}
        tabs={
          <TabList label={t('viewGroup')}>
            <Tab value="dueDate">{t('mineByDate')}</Tab>
            <Tab value="project">{t('mineByProject')}</Tab>
          </TabList>
        }
        actions={
          <>
            <Switch
              checked={includeCompleted}
              label={t('mineShowFinished')}
              onCheckedChange={(checked) => {
                ask({ includeCompleted: checked })
              }}
            />
            <Button variant="ghost" onClick={time.onFollow}>
              {t('myTimeTitle')}
            </Button>
          </>
        }
      />
      <ListFilterChips
        label={t('mineStates')}
        items={stateFilters(list.counts, handlingStates, t)}
        selected={handlingStates}
        onToggle={(id) => {
          if (isHandlingState(id))
            ask({ handlingStates: toggled(handlingStates, id) })
        }}
      />
      <TabPanel key={revision} value={sort} focusable={false}>
        <Items
          list={list}
          question={question}
          linkTo={linkTo}
          opened={opened?.place.recordId}
          focusRef={attach}
          onOpen={open}
        />
      </TabPanel>
      {opened &&
        renderItem({
          place: opened.place,
          open: opened.open,
          focusRequest: opened.focus,
          returnFocus: ref,
          onClose: () => {
            setOpened({ ...opened, open: false })
          },
          onChanged: list.readAgain,
        })}
    </Tabs>
  )
}

function Items({
  list,
  question: { sort, includeCompleted, handlingStates },
  linkTo,
  opened,
  focusRef,
  onOpen,
}: {
  list: ReturnType<typeof useMyWork>
  question: WorkQuestion
  linkTo: MyWorkPageProps['linkTo']
  opened: string | undefined
  focusRef: ReturnType<typeof useListFocus>['attach']
  onOpen: (place: RecordPlace) => void
}) {
  const t = useMessages()
  const locale = useLocale()
  const { weekStartsOn } = useDateLabels(locale)
  const { answer, more, stale, readAgain } = list
  const [initial] = useState(currentDay)
  const pages = answer.state === 'ready' ? answer.value : []
  const today = pages.at(-1)?.today ?? initial
  const { date } = useDateTexts(today)
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  const empty = pages.every((page) => page.items.length === 0)
  if (answer.state === 'failed' || (empty && stale))
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('placesFailed')}
        description={t('invitationFailedDetail')}
        action={{
          label: t('drawerRetry'),
          onClick: answer.state === 'failed' ? answer.onRetry : readAgain,
        }}
      />
    )
  if (empty && !more)
    return (
      <EmptyState
        level={2}
        icon="CircleCheck"
        title={t(handlingStates.length ? 'mineNoneInState' : 'mineEmpty')}
        description={t(
          handlingStates.length ? 'mineNoneInStateDetail' : 'mineEmptyDetail',
        )}
      />
    )
  const groups = rowsOf(pages, sort, {
    t,
    today,
    date,
    weekStartsOn,
    linkTo,
    onOpen,
    finishedLabel: t('mineFinished'),
    includeCompleted,
    sameState: handlingStates.length === 1,
  })
  return (
    <GroupedLinkList
      groups={groups}
      opened={opened}
      focusRef={focusRef}
      footer={
        <LoadMore
          more={more}
          labels={{
            load: t('inboxMore'),
            failed: t(stale ? 'mineRefreshFailed' : 'inboxMoreFailed'),
            all: t('inboxMoreAll'),
          }}
        />
      }
    />
  )
}
