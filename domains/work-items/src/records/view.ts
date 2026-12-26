import type { ViewQuery } from '@aster/view-query'
import type {
  RecordFilter,
  RecordGroupBy,
  RecordQuestion,
  RecordType,
} from '../record/api'
import type { WorkItemDisplay, WorkItemView } from '../types'
import { firstLook, isCalendar, layoutOf } from '../view-looks'
import {
  criteriaOf,
  groupBy,
  groupedField,
  intersection,
  laneBy,
  toQuestion,
  withManualOrder,
} from './question'
import { empty, readFilter, readSort } from './view-criteria'
import type {
  NewView,
  SavedView,
  ViewBoard,
  ViewEdit,
  ViewQuickFilter,
  ViewSchedule,
} from './view-types'

// The editor owns only this draft. The full original stays in the metadata cache.
export type ViewState = {
  readonly query: ViewQuery
  readonly look: WorkItemView
  readonly display: WorkItemDisplay
  // The field that divides the columns of a board, and how much fits into each.
  readonly lane: string | undefined
  readonly limits: NonNullable<ViewBoard['columnLimits']>
  readonly calendar: ViewSchedule['calendar']
  readonly quickFilters: readonly ViewQuickFilter[]
  readonly foreign: boolean
}

function storedFilter({ filter, statusId, assigneeId }: SavedView) {
  return intersection([
    filter,
    statusId === undefined
      ? undefined
      : {
          property: 'status',
          operator: 'any_of',
          value: [statusId],
        },
    assigneeId === undefined
      ? undefined
      : {
          property: 'assignee',
          operator: 'any_of',
          value: [assigneeId],
        },
  ])
}

function protectedCriteria(saved: SavedView) {
  return saved.criteriaAudience === 'project_administrators'
}

function calendarOf(type: RecordType, saved: SavedView | undefined) {
  const calendar = saved?.schedule?.calendar
  if (saved?.stale !== true || !calendar) return calendar
  const { startFieldId, endFieldId } = calendar
  const present = (id: string) => type.fields.some((field) => field.id === id)
  return present(startFieldId) &&
    (endFieldId === undefined || present(endFieldId))
    ? calendar
    : undefined
}

// Fields that are gone, and those that this type never had, have no place in the toolbar.
function shownField(type: RecordType, by: RecordGroupBy | undefined) {
  const id = by && groupedField(by)
  return id !== undefined && groupBy(type, id) ? id : undefined
}

function storedGroup(type: RecordType, saved?: SavedView) {
  const former =
    saved?.mode === 'board' && saved.groupFieldId !== undefined
      ? { fieldId: saved.groupFieldId }
      : undefined
  const id = shownField(type, saved?.groupBy ?? former)
  return id === undefined ? [] : [id]
}

function shownLane(type: RecordType, by: ViewBoard['swimlaneBy']) {
  const id = by && groupedField(by)
  return id !== undefined && laneBy(type, id) ? id : undefined
}

function settingOf(type: RecordType, id: string | undefined) {
  return id === undefined ? undefined : groupBy(type, id)
}

// The scales that a view can keep.
function zoomOf({ scale }: WorkItemDisplay): ViewSchedule['zoom'] {
  switch (scale) {
    case 'two-months':
    case 'half-year':
      return undefined
    case 'day':
    case 'week':
    case 'month':
    case 'quarter':
    case 'year':
    case undefined:
      return scale
  }
}

export function canSaveScale({ look, display }: ViewState) {
  return (
    look === 'board' ||
    display.scale === undefined ||
    zoomOf(display) !== undefined
  )
}

export function openView(type: RecordType, saved?: SavedView): ViewState {
  // Fixed membership and its criteria stay on the server. The panel can only narrow them.
  const base = saved?.scope === 'fixed' ? undefined : saved
  const protectedView = base !== undefined && protectedCriteria(base)
  const filter = protectedView
    ? undefined
    : readFilter(type, base && storedFilter(base))
  const calendar = calendarOf(type, saved)
  const layout = saved?.schedule?.layout ?? firstLook
  const hasDates =
    type.isTask ||
    type.overallSchedule !== undefined ||
    (isCalendar(layout) && calendar !== undefined)
  return {
    query: {
      text: protectedView ? '' : (base?.search ?? ''),
      filter: filter ?? empty,
      sort: base && !protectedView ? readSort(type, base) : [],
      group: storedGroup(type, saved),
    },
    look:
      saved?.mode === 'board'
        ? 'board'
        : saved?.stale === true && !hasDates
          ? firstLook
          : layout,
    display: {
      scale: saved?.schedule?.zoom,
      color: shownField(type, saved?.schedule?.colorBy),
    },
    lane: shownLane(type, saved?.board?.swimlaneBy),
    limits: saved?.board?.columnLimits ?? [],
    calendar,
    quickFilters: saved?.quickFilters ?? [],
    foreign: filter === undefined,
  }
}

// A board without a field stands by status.
function groupOf({ look, query: { group } }: ViewState) {
  const [field] = group
  return look === 'board' && field === 'status' ? undefined : field
}

// Lanes and limits belong to the columns of the workflow.
export function hasStatusColumns(draft: ViewState) {
  return draft.look === 'board' && groupOf(draft) === undefined
}

// What stands on the board now. Other columns have neither lanes nor limits.
export function dividersOf(draft: ViewState) {
  const { lane, limits } = hasStatusColumns(draft)
    ? draft
    : { lane: undefined, limits: [] }
  return {
    lane,
    limits: new Map(limits.map((one) => [one.statusId, one.limit])),
  }
}

// Compare the server meanings. Panel row IDs and equivalent decimal spellings don't count.
function changes(
  type: RecordType,
  saved: SavedView | undefined,
  draft: ViewState,
) {
  const initial = openView(type, saved)
  const before = criteriaOf(type, initial.query)
  const after = criteriaOf(type, draft.query)
  const filter =
    initial.foreign !== draft.foreign ||
    JSON.stringify(before.filter) !== JSON.stringify(after.filter)
  const search = before.search !== after.search
  const sort = JSON.stringify(before.sorts) !== JSON.stringify(after.sorts)
  const quick =
    JSON.stringify(initial.quickFilters) !== JSON.stringify(draft.quickFilters)
  const board = draft.look === 'board'
  const group =
    initial.query.group[0] !== draft.query.group[0] &&
    groupOf(initial) !== groupOf(draft)
  const zoom = zoomOf(draft.display)
  const scale = !board && zoom !== undefined && zoom !== initial.display.scale
  const color = !board && initial.display.color !== draft.display.color
  const columns = hasStatusColumns(draft)
  const lane = columns && initial.lane !== draft.lane
  const limits =
    columns && JSON.stringify(initial.limits) !== JSON.stringify(draft.limits)
  const layout =
    initial.look !== draft.look ||
    (!board &&
      JSON.stringify(initial.calendar) !== JSON.stringify(draft.calendar))
  return {
    group,
    lane,
    limits,
    scale,
    color,
    filter,
    search,
    sort,
    quick,
    layout,
    criteria: filter || search || sort,
  }
}

export function changedView(
  type: RecordType,
  saved: SavedView,
  draft: ViewState,
) {
  return Object.values(changes(type, saved, draft)).some(Boolean)
}

export function canEditQuickFilters(saved: SavedView) {
  return saved.canEdit && saved.scope !== 'fixed'
}

export function canCopyView(saved: SavedView, draft: ViewState) {
  return saved.scope !== 'fixed' && !(protectedCriteria(saved) && draft.foreign)
}

// Without a replacement the server keeps what an edit leaves out, and refuses another
// grouping, other lanes or limits, a first schedule and the end of one.
function replaces(type: RecordType, saved: SavedView, draft: ViewState) {
  const { criteria, group, lane, limits, color } = changes(type, saved, draft)
  const { schedule } = settings(type, saved, draft, '', saved.visibility)
  return (
    criteria ||
    group ||
    lane ||
    limits ||
    (saved.board !== undefined && !hasStatusColumns(draft)) ||
    (schedule === undefined) !== (saved.schedule === undefined) ||
    (color && schedule?.colorBy === undefined)
  )
}

export function canSaveView(
  type: RecordType,
  saved: SavedView,
  draft: ViewState,
) {
  if (!canEditQuickFilters(saved)) return false
  if (!replaces(type, saved, draft)) return true
  return saved.canReplaceCriteria && canCopyView(saved, draft)
}

export function quickFilter(type: RecordType, draft: ViewState) {
  return criteriaOf(type, draft.query).filter
}

function combined(
  saved: SavedView | undefined,
  draft: ViewState,
  filter: RecordFilter | undefined,
) {
  return saved && draft.foreign
    ? intersection([storedFilter(saved), filter])
    : filter
}

// A saved order can be absent from the toolbar, for example a formula.
export function isSorted(
  type: RecordType,
  saved: SavedView | undefined,
  draft: ViewState,
) {
  if (draft.query.sort.length > 0) return true
  if (!saved || changes(type, saved, draft).sort) return false
  if (protectedCriteria(saved)) return draft.foreign || saved.scope === 'fixed'
  if (saved.formulaSort) return true
  const [first, ...others] = saved.fieldSorts ?? []
  return (
    first !== undefined &&
    (others.length > 0 ||
      !(
        'property' in first &&
        first.property === 'manual' &&
        first.direction === 'asc'
      ))
  )
}

// Explicit filters only narrow a view. Once a criterion changes we must detach
// to replace it. An opaque predicate remains on the server until explicitly removed.
export function viewQuestion(
  projectId: string,
  type: RecordType,
  saved: SavedView | undefined,
  draft: ViewState,
  quickFilterIds: readonly string[],
): RecordQuestion {
  const query = toQuestion(projectId, type, draft.query)
  if (!saved) return query
  const differences = changes(type, saved, draft)
  const attached =
    saved.scope === 'fixed' ||
    (draft.foreign && protectedCriteria(saved)) ||
    (!differences.search && (!differences.filter || draft.foreign))
  const selected = draft.quickFilters.filter(({ id }) =>
    quickFilterIds.includes(id),
  )
  if (attached) {
    const known = (saved.quickFilters ?? []).map(({ id }) => id)
    const ids = selected
      .filter(({ id }) => known.includes(id))
      .map(({ id }) => id)
    const local = selected.filter(({ id }) => !known.includes(id))
    return {
      ...query,
      viewId: saved.id,
      ...(saved.columns !== undefined && {
        fieldIds: type.fields.map(({ id }) => id),
      }),
      ...(ids.length > 0 && { quickFilterIds: ids }),
      search: differences.search ? query.search : '',
      filter: intersection([
        differences.filter ? query.filter : undefined,
        ...local.map(({ filter }) => filter),
      ]),
      sorts:
        !differences.sort &&
        (protectedCriteria(saved) ||
          saved.formulaSort ||
          (saved.fieldSorts?.length ?? 0) > 0)
          ? []
          : query.sorts,
    }
  }
  return {
    ...query,
    filter: intersection([
      combined(saved, draft, query.filter),
      ...selected.map(({ filter }) => filter),
    ]),
    ...(!protectedCriteria(saved) &&
      !differences.sort &&
      (saved.formulaSort
        ? { sorts: [], formulaSort: saved.formulaSort }
        : saved.fieldSorts &&
          saved.fieldSorts.length > 0 && { sorts: saved.fieldSorts })),
  }
}

// What nobody changed goes back as it came, also when this page cannot show it. An empty
// board takes the lanes and the limits away.
function boardOf(
  type: RecordType,
  saved: SavedView | undefined,
  draft: ViewState,
): { board?: ViewBoard } {
  if (!hasStatusColumns(draft)) return {}
  const { lane, limits } = changes(type, saved, draft)
  const { swimlaneBy, columnLimits } = saved?.board ?? {}
  const by = lane
    ? draft.lane === undefined
      ? undefined
      : laneBy(type, draft.lane)
    : swimlaneBy
  const kept = limits ? draft.limits : columnLimits
  const board = {
    ...(by && { swimlaneBy: by }),
    ...(kept && kept.length > 0 && { columnLimits: kept }),
  }
  return saved?.board || Object.keys(board).length > 0 ? { board } : {}
}

function settings(
  type: RecordType,
  saved: SavedView | undefined,
  draft: ViewState,
  name: string,
  visibility: NewView['visibility'],
): NewView {
  const layout = layoutOf(draft.look)
  const change = changes(type, saved, draft)
  const [field] = draft.query.group
  const groupBy = settingOf(type, field)
  const { calendar: _, zoom, colorBy, ...rest } = saved?.schedule ?? {}
  const calendar = draft.calendar
  // What nobody changed goes back as it came, also when this page cannot show it.
  const scale = change.scale ? zoomOf(draft.display) : zoom
  const color = change.color ? settingOf(type, draft.display.color) : colorBy
  return {
    name: name.trim(),
    visibility,
    typeId: type.id,
    mode: layout === undefined ? 'board' : 'list',
    ...(layout !== undefined &&
      (layout !== firstLook ||
        saved?.schedule !== undefined ||
        calendar !== undefined ||
        scale !== undefined ||
        color !== undefined) && {
        schedule: {
          ...rest,
          layout,
          ...(calendar && { calendar }),
          ...(scale && { zoom: scale }),
          ...(color && { colorBy: color }),
        },
      }),
    ...boardOf(type, saved, draft),
    ...(saved?.columns !== undefined && { columns: saved.columns }),
    ...(change.group || !saved
      ? groupBy && { groupBy }
      : {
          ...(saved.groupBy && { groupBy: saved.groupBy }),
          ...(saved.groupFieldId !== undefined && {
            groupFieldId: saved.groupFieldId,
          }),
        }),
    ...((draft.quickFilters.length > 0 ||
      saved?.quickFilters !== undefined) && {
      quickFilters: draft.quickFilters,
    }),
  }
}

function criteria(
  type: RecordType,
  saved: SavedView | undefined,
  draft: ViewState,
): Partial<NewView> {
  const { search, sorts, filter } = criteriaOf(type, draft.query)
  const differences = saved ? changes(type, saved, draft) : undefined
  const apply = combined(saved, draft, filter)
  const text =
    saved && differences?.search === false && !protectedCriteria(saved)
      ? saved.search
      : search
  return {
    ...(text !== undefined && text !== '' && { search: text }),
    ...(saved && differences?.filter === false
      ? {
          ...(saved.statusId !== undefined && { statusId: saved.statusId }),
          ...(saved.assigneeId !== undefined && {
            assigneeId: saved.assigneeId,
          }),
          ...(saved.filter && { filter: saved.filter }),
        }
      : apply && { filter: apply }),
    ...(saved && differences?.sort === false && !protectedCriteria(saved)
      ? {
          descending: saved.descending,
          ...(saved.formulaSort
            ? { formulaSort: saved.formulaSort }
            : { fieldSorts: withManualOrder(saved.fieldSorts ?? []) }),
        }
      : { fieldSorts: withManualOrder(sorts) }),
  }
}

// Only remove missing references on an explicit save of a server-marked stale view.
// Keep operands we cannot edit, including unsupported properties and old statuses.
function clean(type: RecordType, fields: NewView): NewView {
  const present = (id: string) => type.fields.some((field) => field.id === id)
  const column = (id: string) => id.startsWith('__') || present(id)
  function kept<By extends RecordGroupBy>(by: By | undefined) {
    return by && (!('fieldId' in by) || present(by.fieldId)) ? by : undefined
  }
  function remaining(node: RecordFilter): RecordFilter[] {
    if ('operator' in node)
      return 'fieldId' in node && !present(node.fieldId) ? [] : [node]
    const children = ('all' in node ? node.all : node.any).flatMap(remaining)
    if (children.length === 0) return []
    return ['all' in node ? { all: children } : { any: children }]
  }
  const {
    groupFieldId,
    groupBy,
    filter,
    formulaSort,
    fieldSorts,
    quickFilters,
    columns,
    schedule,
    board,
    ...rest
  } = fields
  const [left] = filter ? remaining(filter) : []
  const { colorBy, ...shown } = schedule ?? {}
  const group = kept(groupBy)
  const lane = kept(board?.swimlaneBy)
  const statuses = type.workflow?.statuses ?? []
  const limits = board?.columnLimits?.filter(({ statusId }) =>
    statuses.some(({ id }) => id === statusId),
  )
  const color = kept(colorBy)
  const sorts = fieldSorts?.filter(
    (key) => !('fieldId' in key) || present(key.fieldId),
  )
  return {
    ...rest,
    ...(columns && { columns: columns.filter(column) }),
    ...(schedule && {
      schedule: {
        ...shown,
        ...(color && { colorBy: color }),
        ...(schedule.columns && { columns: schedule.columns.filter(column) }),
      },
    }),
    ...(board && {
      board: {
        ...(lane && { swimlaneBy: lane }),
        ...(limits && limits.length > 0 && { columnLimits: limits }),
      },
    }),
    ...(groupFieldId !== undefined &&
      present(groupFieldId) && { groupFieldId }),
    ...(group && { groupBy: group }),
    ...(left && { filter: left }),
    ...(formulaSort && present(formulaSort.fieldId)
      ? { formulaSort }
      : { fieldSorts: withManualOrder(sorts ?? []) }),
    ...(quickFilters && {
      quickFilters: quickFilters.flatMap((quick) =>
        remaining(quick.filter).map((one) => ({ ...quick, filter: one })),
      ),
    }),
  }
}

export function newView(
  type: RecordType,
  saved: SavedView | undefined,
  draft: ViewState,
  name: string,
  visibility: NewView['visibility'],
): NewView | undefined {
  if (saved && !canCopyView(saved, draft)) return
  const fields = settings(type, saved, draft, name, visibility)
  const copy = { ...fields, ...criteria(type, saved, draft) }
  return saved?.stale === true ? clean(type, copy) : copy
}

export function editView(
  type: RecordType,
  saved: SavedView,
  draft: ViewState,
  name: string,
): ViewEdit | undefined {
  if (!canSaveView(type, saved, draft)) return
  const fields = settings(type, saved, draft, name, saved.visibility)
  const change = changes(type, saved, draft)
  const replace =
    replaces(type, saved, draft) ||
    (saved.canReplaceCriteria &&
      canCopyView(saved, draft) &&
      (change.quick || saved.stale === true))
  const input = {
    ...fields,
    ...(replace && criteria(type, saved, draft)),
  }
  return {
    ...(replace && saved.stale === true ? clean(type, input) : input),
    revision: saved.revision,
    ...(replace && { replaceCriteria: true }),
  }
}
