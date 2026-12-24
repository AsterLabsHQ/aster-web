import { useLocale, useMessages } from '@aster/i18n'
import { useAnswer } from '@aster/platform'
import { EmptyState, isWeekend, PlaceSkeleton, useListFocus } from '@aster/ui'
import type { ViewQuery } from '@aster/view-query'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { ItemViews } from '../item-views'
import { currentDay } from '../moments'
import type { RecordsApi, RecordType } from '../record/api'
import { describeType } from '../record/definition'
import { peopleOf } from '../record/members'
import type { OpenedWork } from '../record/opened'
import type { WorkItemSchema, WorkItemView } from '../types'
import { useSaves } from '../use-saves'
import { canFilter, sortKey, toQuestion } from './question'
import { useRecordList } from './use-list'

export type RecordListPageProps = {
  readonly api: RecordsApi
  readonly projectId: string
  readonly type: RecordType
  // This person may not change anything in the project.
  readonly readOnly: boolean
  // The member who is signed in.
  readonly me: string
  readonly title: string
  readonly mark: ReactNode
  readonly sidebarButton?: ReactNode
  readonly onTitle: (title: string) => void
  // The item in the address.
  readonly opened: string | undefined
  readonly onOpen: (id: string | undefined) => void
  // The drawer of an item, with what it needs of its project.
  readonly renderItem: (opened: OpenedWork) => ReactNode
}

const everything: ViewQuery = {
  text: '',
  filter: { match: 'all', items: [] },
  sort: [],
  group: [],
}

// The items of one type in a project.
export function RecordListPage({
  api,
  projectId,
  type,
  readOnly,
  me,
  title,
  mark,
  sidebarButton,
  onTitle,
  opened,
  onOpen,
  renderItem,
}: RecordListPageProps) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const [view, setView] = useState<WorkItemView>('table')
  const [query, setQuery] = useState(everything)
  const [focusRequest, setFocusRequest] = useState<object>()
  // The drawer still shows its item while it slides out.
  const [last, setLast] = useState(opened)
  if (opened !== undefined && opened !== last) setLast(opened)
  const focus = useListFocus()
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  const members = useAnswer({
    kind: 'metadata',
    name: ['members', projectId],
    staleTime: 60_000,
    read: (signal) => api.members(projectId, signal),
    select: (all) => all,
  })
  const list = useRecordList({
    api,
    projectId,
    type,
    question: toQuestion(projectId, type, query),
    opened,
  })
  const saves = useSaves(list.save)
  const schema: WorkItemSchema = {
    ...describeType(
      type,
      {
        owner: t('gridOwner'),
        schedule: t('gridSchedule'),
        estimate: t('gridEstimate'),
      },
      readOnly,
    ),
    kind: type.name,
    people: peopleOf(members.state === 'ready' ? members.value : [], me),
    abilities: (id) => ({
      filterable: canFilter(type, id),
      sortable: sortKey(type, id) !== undefined,
      groupable: false,
    }),
  }
  const failed = members.state === 'failed' ? members.onRetry : list.onRetry
  const ready = list.answered && members.state === 'ready'
  function notice() {
    if (ready) return undefined
    return failed ? (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('itemsLoadFailed')}
        description={t('invitationFailedDetail')}
        action={{ label: t('drawerRetry'), onClick: failed }}
      />
    ) : (
      <PlaceSkeleton label={t('itemsLoading')} />
    )
  }
  return (
    <>
      <ItemViews
        title={title}
        mark={mark}
        sidebarButton={sidebarButton}
        source={{
          locale,
          today,
          calendar: { isNonWorking: isWeekend },
          schema,
          view,
          onViewChange: setView,
          query,
          onQueryChange: setQuery,
          busy: list.busy,
          rows: list.rows,
          onBulkChange: readOnly ? undefined : list.changeAll,
        }}
        saves={saves}
        opened={opened}
        onOpen={(id) => {
          setFocusRequest({})
          onOpen(id)
        }}
        focusRef={focus.attach}
        notice={notice()}
      />
      {last !== undefined &&
        renderItem({
          open: opened !== undefined,
          place: { projectId, recordId: last },
          focusRequest,
          returnFocus: focus.ref,
          onClose: () => {
            onOpen(undefined)
          },
          onChanged: () => {
            void list.refresh()
          },
        })}
    </>
  )
}
