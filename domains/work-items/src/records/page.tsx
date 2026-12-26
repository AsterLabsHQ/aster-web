import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { useAnswer } from '@aster/platform'
import {
  EmptyState,
  isWeekend,
  PlaceSkeleton,
  useListFocus,
  type FormDialogProps,
} from '@aster/ui'
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react'
import { ItemViews } from '../item-views'
import type { RecordListApi, RecordsApi, RecordType } from '../record/api'
import { describeType } from '../record/definition'
import { peopleOf } from '../record/members'
import type { OpenedWork } from '../record/opened'
import type { WorkItemDays, WorkItemSchema, WorkItemStart } from '../types'
import { useSaves } from '../use-saves'
import { canFilter, sortKey } from './question'
import { useRecordList } from './use-list'
import { useViewTools, type ViewSelection } from './view-tools'
import type { SavedViewsApi } from './view-types'
import { isCalendar } from '../view-looks'

export type RecordListPageProps = {
  readonly api: Pick<RecordsApi, 'members' | 'change' | 'newKey'> &
    RecordListApi &
    SavedViewsApi
  readonly views: ViewSelection
  readonly projectId: string
  readonly type: RecordType
  // The version of the project's types that `type` belongs to.
  readonly configRevision: number | undefined
  // The list already knows a newer one.
  readonly onOutdated: () => void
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
  // The dialog for a new item of this type.
  readonly renderNewItem: (state: {
    open: boolean
    day: WorkItemStart['day']
    calendarFields: WorkItemDays['calendar']
    onClose: () => void
    onCreated: () => void
    returnFocus: FormDialogProps['returnFocus']
  }) => ReactNode
  // The drawer of an item, with what it needs of its project.
  readonly renderItem: (opened: OpenedWork) => ReactNode
}

// The items of one type in a project.
export function RecordListPage({
  api,
  views,
  projectId,
  type,
  configRevision = Infinity,
  onOutdated,
  readOnly,
  me,
  title,
  mark,
  sidebarButton,
  onTitle,
  opened,
  onOpen,
  renderNewItem,
  renderItem,
}: RecordListPageProps) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const tools = useViewTools(api, projectId, type, views, onOutdated)
  const { draft, change } = tools
  const { query, look: view } = draft
  const [creating, setCreating] = useState(false)
  const [day, setDay] = useState<WorkItemStart['day']>()
  const [opener, setOpener] = useState<FormDialogProps['returnFocus']>()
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
    question: tools.question,
    revision: views.current?.revision,
    onUnavailable: views.onUnavailable,
    onQuickMissing: tools.onQuickMissing,
    opened,
    readOnly,
    calendar: isCalendar(view),
    calendarFields: draft.calendar,
  })
  const outdated = (list.configRevision ?? 0) > configRevision
  const tellOutdated = useEffectEvent(onOutdated)
  useEffect(() => {
    if (outdated) tellOutdated()
  }, [outdated])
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
  const failed = [
    members.state === 'failed' ? members.onRetry : undefined,
    list.onRetry,
  ].filter((retry) => retry !== undefined)
  function retry() {
    for (const again of failed) again()
  }
  const ready = list.answered && members.state === 'ready'
  function create(
    start: WorkItemStart,
    button: FormDialogProps['returnFocus'],
  ) {
    setDay(start.day)
    setOpener(button)
    setCreating(true)
  }
  function notice() {
    if (ready) return undefined
    return failed.length > 0 ? (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('itemsLoadFailed')}
        description={t('invitationFailedDetail')}
        action={{ label: t('drawerRetry'), onClick: retry }}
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
          onViewChange: (look) => {
            change({ ...draft, look })
          },
          query,
          onQueryChange: (next) => {
            change({ ...draft, query: next })
          },
          busy: list.busy,
          onRetry: ready ? list.onRetry : undefined,
          rows: list.rows,
          days: list.days,
          rules: list.rules,
          onBulkChange: readOnly ? undefined : list.changeAll,
          onCreate: readOnly ? undefined : create,
        }}
        saves={saves}
        opened={opened}
        onOpen={(id) => {
          setFocusRequest({})
          onOpen(id)
        }}
        focusRef={focus.attach}
        notice={notice()}
        bar={tools.bar}
        trailing={tools.trailing}
        viewNotice={tools.notice}
      />
      {tools.dialog}
      {!readOnly &&
        renderNewItem({
          open: creating,
          day,
          calendarFields: list.days.calendar,
          returnFocus: opener,
          onClose: () => {
            setCreating(false)
          },
          onCreated: () => {
            void list.refresh()
          },
        })}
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
