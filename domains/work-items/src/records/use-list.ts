import type { GridSelection } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { useQueue } from '@aster/platform'
import { useRefusalToast } from '../use-saves'
import { useRecordBoard } from './use-board'
import { mostMoved } from './move'
import { selectedRows, selectionSize } from './selection'
import { useRecordWindows, windowSize } from './use-windows'
import { useEffect, useEffectEvent, useState } from 'react'
import type {
  RecordMember,
  RecordPlacement,
  RecordQuestion,
  RecordRow,
  RecordListApi,
  RecordsApi,
  RecordType,
} from '../record/api'
import {
  applyPatch,
  describeRow,
  rowStatus,
  statusOptions,
  type RecordItem,
} from '../record/definition'
import { fieldPrefix, task } from '../record/names'
import { useItemEdits } from './use-item-edits'
import { useRefusals } from '../record/use-record'
import type { ListRules } from '../view-props'
import { canMove, writable } from './rights'
import { forDays, type CalendarRange } from './question'
import type {
  WorkItem,
  WorkItemChange,
  WorkItemDays,
  WorkItemRows,
  WorkItemSchema,
} from '../types'

// A row keeps its item for as long as the server says the same about it.
const items = new WeakMap<RecordType, WeakMap<RecordRow, RecordItem>>()
function itemOf(row: RecordRow, type: RecordType) {
  const known = items.get(type) ?? new WeakMap<RecordRow, RecordItem>()
  items.set(type, known)
  const item = known.get(row) ?? describeRow(row, type)
  known.set(row, item)
  return item
}

// A schedule or a transition must wait for the server, including in a mixed paste.
function preview(
  item: RecordItem,
  { patch }: WorkItemChange,
  type: RecordType,
) {
  const { values, status } = patch
  if (status !== undefined) return item
  const overall = type.overallSchedule
  if (
    values &&
    (values.has(task.schedule) ||
      values.has(task.estimate) ||
      (overall &&
        (values.has(fieldPrefix + overall.dateRangeFieldId) ||
          values.has(fieldPrefix + overall.estimateFieldId))))
  )
    return item
  return applyPatch(item, patch)
}

// The items of one type in a project, as the server puts them in order, and their changes.
export function useRecordList({
  api,
  projectId,
  type,
  question,
  revision,
  onUnavailable,
  onQuickMissing,
  opened,
  readOnly,
  calendar,
  calendarFields,
  field,
  lane,
  limits,
  board,
  members,
  schema,
  sorted,
}: {
  api: Pick<RecordsApi, 'change' | 'readStep'> & RecordListApi
  field: string | undefined
  lane: string | undefined
  limits: ReadonlyMap<string, number>
  board: boolean
  sorted: boolean
  schema: WorkItemSchema
  members: readonly RecordMember[]
  projectId: string
  type: RecordType
  question: RecordQuestion
  revision: string | undefined
  onUnavailable: () => void
  onQuickMissing: () => void
  calendarFields: WorkItemDays['calendar']
  opened: string | undefined
  readOnly: boolean
  calendar: boolean
}) {
  const t = useMessages()
  const refusalText = useRefusals()
  const enqueue = useQueue()
  const report = useRefusalToast(t('itemsNotMoved'))
  const [range, setRange] = useState<CalendarRange>()
  const daysQuestion =
    calendar && range
      ? forDays(question, type, range, calendarFields)
      : undefined
  const list = useRecordWindows({
    api,
    type,
    question: daysQuestion ?? question,
    revision,
    field,
    lane,
    board,
    schema,
    members,
    opened,
    readOnly,
    onUnavailable,
    onQuickMissing,
  })
  const { total, visible } = list
  const statuses = statusOptions(type)
  // Use the actual displayed window, even while another query is on its way.
  function displayed({ id }: WorkItem) {
    const row = visible(id)
    if (!row) throw Error('RECORDS_WINDOW')
    return row
  }
  const { save, waiting } = useItemEdits(
    api,
    type,
    projectId,
    list,
    readOnly,
    enqueue,
  )
  function shown(row: RecordRow): WorkItem {
    const item = waiting
      .filter(({ id }) => id === row.id)
      .reduce((current, one) => preview(current, one, type), itemOf(row, type))
    return {
      ...item,
      readOnly: readOnly || item.readOnly,
      type: type.isTask ? 'task' : 'requirement',
    }
  }
  function rank(ids: readonly string[], placement: RecordPlacement) {
    return enqueue(async () => {
      if (readOnly) return refusalText('forbidden')
      if (sorted) return t('itemsSortedOrder')
      if (ids.length > mostMoved) return t('itemsMoveLimit')
      if (ids.includes(placement.beforeId ?? placement.afterId))
        return t('itemsStalePlace')
      const result = await api.rank(projectId, ids, placement)
      await list.refresh()
      if (result === 'placement') return t('itemsStalePlace')
      return result === undefined ? undefined : refusalText(result)
    })
  }
  async function order(selection: GridSelection, placement: RecordPlacement) {
    if (selectionSize(selection, total) > mostMoved) return t('itemsMoveLimit')
    const ordered = await selectedRows(list, selection, undefined, true)
    return rank(
      ordered.map(({ id }) => id),
      placement,
    )
  }
  const cards = useRecordBoard({
    list,
    schema,
    field: field ?? 'status',
    lane,
    limits,
    projectId,
    readOnly,
    sorted,
    shown,
    save,
    rank,
  })
  const rules: ListRules = {
    current: (item) => rowStatus(displayed(item)),
    canEdit: (item, field) => {
      if (readOnly) return false
      const row = displayed(item)
      return field === 'status'
        ? statuses.some(({ id }) => canMove(row, id, false))
        : writable(row, field)
    },
  }
  // The calendar asks only for rows touching its dates. Read successive windows as they arrive.
  const onDays = daysQuestion !== undefined && !list.busy
  const failed = list.onRetry !== undefined
  const scheduled: WorkItem[] = []
  if (onDays) {
    for (let index = 0; index < total; index++) {
      const row = list.item(index)
      if (!row) break
      scheduled.push(shown(row))
    }
  }
  const loaded = scheduled.length
  const more = useEffectEvent(() => {
    list.onRangeChange(0, Math.min(total, loaded + windowSize))
  })
  useEffect(() => {
    if (onDays && !failed && loaded < total) more()
  }, [onDays, failed, loaded, total, list.key])
  const days: WorkItemDays = {
    calendar: calendarFields && {
      startFieldId: fieldPrefix + calendarFields.startFieldId,
      ...(calendarFields.endFieldId !== undefined && {
        endFieldId: fieldPrefix + calendarFields.endFieldId,
      }),
    },
    items: scheduled,
    loading: !failed && (!onDays || loaded < total),
    onRangeChange: (first, last) => {
      setRange({ first, last })
    },
  }
  const rows: WorkItemRows = {
    ...list.tableRows(shown),
    sorted,
    onRank: readOnly
      ? undefined
      : async (selection, placement) => {
          await report(order(selection, placement))
        },
  }
  return {
    ...cards,
    unreadable: list.grouped?.unreadable ?? 0,
    rows,
    days,
    rules,
    shown: list.answered ? list.shown : undefined,
    total,
    answered: list.answered,
    busy: list.busy,
    onRetry: list.onRetry,
    refresh: list.refresh,
    // The rows at hand, and the state in which they are.
    ids: list.ids,
    revisionOf: (id: string) => visible(id)?.revision,
    save,
    // Goes up when somebody changes the types of the project.
    configRevision: list.configRevision,
    windows: list,
  }
}
