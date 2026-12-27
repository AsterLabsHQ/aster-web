import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { useAnswer } from '@aster/platform'
import {
  EmptyState,
  NoticeBar,
  isWeekend,
  PlaceSkeleton,
  useListFocus,
  type FormDialogProps,
} from '@aster/ui'
import { useEffect, useEffectEvent, useLayoutEffect, useState } from 'react'
import type { RecordListPageProps } from './page-props'
export type { RecordListPageProps } from './page-props'
import { ItemViews } from '../item-views'
import { describeType } from '../record/definition'
import { peopleOf } from '../record/members'
import type { WorkItemPreset, WorkItemSchema, WorkItemStart } from '../types'
import { useSaves } from '../use-saves'
import { dividersOf, isSorted } from './view'
import { createPart } from '../part'
import { PartLoader } from '../part-loader'
import { choicesReading } from '../sprints/choices'
import { listChanged } from '../live/feed'
import { useLive } from '../live/use-live'
import type { MoveContext } from './move-dialog'
import { canFilter, groupBy, sortKey } from './question'
import { useRecordList } from './use-list'
import { useListCommands } from './commands'
import { useViewTools } from './view-tools'
import { isCalendar } from '../view-looks'

// What a move asks for, such as the form of a step. Most moves ask nothing.
function loadMoves() {
  return import('./move-dialog')
}
const moves = createPart<MoveContext>(loadMoves)

// The items of one type in a project.
export function RecordListPage({
  api,
  views,
  projectId,
  type,
  configRevision = Infinity,
  onOutdated,
  readOnly,
  canCreate,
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
  const [preset, setPreset] = useState<WorkItemPreset>()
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
  const directory = members.state === 'ready' ? members.value : []
  // A filter by the active sprints works without their names.
  const inSprints = type.inSprints === true
  const sprints = useAnswer({
    ...choicesReading(api, projectId, inSprints),
    select: (all) => all,
  })
  const planned = sprints.state === 'ready' ? sprints.value : undefined
  const board = view === 'board'
  const field = isCalendar(view)
    ? undefined
    : (query.group[0] ?? (board ? 'status' : undefined))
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
    ...(inSprints && { sprints: planned ?? [] }),
    people: peopleOf(directory, me),
    abilities: (id) => ({
      filterable: canFilter(type, id),
      sortable: sortKey(type, id) !== undefined,
      groupable: groupBy(type, id) !== undefined,
    }),
  }
  const list = useRecordList({
    api,
    projectId,
    type,
    question: tools.question,
    schema,
    members: directory,
    sorted: isSorted(type, views.current, draft),
    field,
    ...dividersOf(draft),
    board,
    revision: views.current?.revision,
    onUnavailable: views.onUnavailable,
    onQuickMissing: tools.onQuickMissing,
    opened,
    readOnly,
    calendar: isCalendar(view),
    calendarFields: draft.calendar,
  })
  const commands = useListCommands(
    api,
    schema,
    readOnly,
    canCreate,
    tools.question,
    list.windows,
    focus.ref,
    {
      page: { locale, today, calendar: { isNonWorking: isWeekend } },
      members: directory,
      type,
    },
  )
  const outdated = (list.configRevision ?? 0) > configRevision
  const tellOutdated = useEffectEvent(onOutdated)
  useEffect(() => {
    if (outdated) tellOutdated()
  }, [outdated])
  useLive(api, projectId, list.ids, (news) => {
    if (listChanged(news, list.revisionOf)) void list.refresh()
    if (news.configRevision > configRevision) onOutdated()
  })
  const saves = useSaves(list.save)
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
    setPreset(list.preset(start))
    setOpener(button ?? focus.ref)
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
        menu={commands.menu}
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
          display: draft.display,
          onDisplayChange: (display) => {
            change({ ...draft, display })
          },
          query,
          onQueryChange: (next) => {
            change({ ...draft, query: next })
          },
          busy: list.busy,
          onRetry: ready ? list.onRetry : undefined,
          rows: list.rows,
          board: list.board,
          days: list.days,
          rules: { ...list.rules, selection: commands.selection },
          onCreate: canCreate ? create : undefined,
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
        viewNotice={
          <>
            {tools.notice}
            {list.unreadable > 0 && (
              <NoticeBar
                label={t('viewGroup')}
                icon="CircleAlert"
                text={t('itemsUnreadableGroup', { count: list.unreadable })}
              >
                {null}
              </NoticeBar>
            )}
          </>
        }
      />
      {tools.dialog}
      {commands.dialog}
      {list.prompt && (
        <PartLoader
          part={moves}
          context={{
            prompt: list.prompt,
            api,
            type,
            people: schema.people,
            members: directory,
            returnFocus: focus.ref,
            page: { locale, today, calendar: { isNonWorking: isWeekend } },
          }}
        />
      )}
      {canCreate &&
        renderNewItem({
          open: creating,
          day,
          preset,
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
