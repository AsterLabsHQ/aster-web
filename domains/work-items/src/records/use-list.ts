import type { GridSelection } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { useQueue, useRefreshOf } from '@aster/platform'
import { useRefusalToast } from '../use-saves'
import { useRecordBoard } from './use-board'
import { mostMoved, type CardSave } from './move'
import { selectedRows, selectionSize } from './selection'
import { useRecordWindows, windowSize } from './use-windows'
import { useEffect, useEffectEvent, useState } from 'react'
import type {
  RecordChange,
  RecordEdit,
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
  fieldPrefix,
  rowStatus,
  statusOptions,
  task,
  toRecordChange,
  type RecordItem,
} from '../record/definition'
import { createRow } from '../record/row'
import { historyName, recordKey, useRefusals } from '../record/use-record'
import type { ListRules } from '../view-props'
import { allowedStep, canMove, denied, unfinished, writable } from './rights'
import { forDays, type CalendarRange } from './question'
import type {
  WorkItem,
  WorkItemChange,
  WorkItemDays,
  WorkItemRefusal,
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

function chunks<Value>(values: readonly Value[], size: number) {
  return Array.from({ length: Math.ceil(values.length / size) }, (_, index) =>
    values.slice(index * size, (index + 1) * size),
  )
}
// What the server takes at once. It moves items on their own, after all other changes.
function batches(changes: readonly WorkItemChange[]) {
  const edits = changes.flatMap(({ id, patch }) => {
    const { status: _, ...rest } = patch
    return Object.keys(rest).length > 0 ? [{ id, patch: rest }] : []
  })
  const moves = changes.flatMap(({ id, patch: { status } }) =>
    status === undefined ? [] : [{ id, patch: { status } }],
  )
  return [...chunks(edits, 500), ...chunks(moves, 50)]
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
  const refreshAnswer = useRefreshOf()
  const [chains] = useState(
    () => new Map<string, ReturnType<typeof createRow>>(),
  )
  // The rows that change at the moment. The session may drop them before it is their turn.
  const [changing] = useState(() => new Map<string, RecordRow>())
  const [waiting, setWaiting] = useState<readonly WorkItemChange[]>([])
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
  const done = statuses.find((status) => status.done)
  // Use the actual displayed window, even while another query is on its way.
  function displayed({ id }: WorkItem) {
    const row = visible(id)
    if (!row) throw Error('RECORDS_WINDOW')
    return row
  }
  function rowOf(id: string) {
    return list.get(id) ?? changing.get(id)
  }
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
  function chainOf(id: string) {
    const chain = chains.get(id) ?? createRow()
    chains.set(id, chain)
    return chain
  }
  // The request for a change, or why there is none.
  function editOf(
    { id, patch }: WorkItemChange,
    batch: boolean,
    card?: CardSave,
  ): RecordEdit | string {
    const row = rowOf(id)
    if (!row) return t('placeGone')
    if (chainOf(id).read() !== row.revision) return refusalText('stale')
    if (card) {
      if (card.revisions.get(id) !== row.revision) return refusalText('stale')
      if (readOnly || row.hasNodeFlow === true) return refusalText('forbidden')
      if (patch.status !== undefined) {
        const target = allowedStep(row, patch.status, batch)
        const step = card.steps.get(id)
        if (
          !target ||
          (target.willArchive === true && !card.archiveIds.includes(id)) ||
          ((target.requiresForm === true || target.hasForm === true) &&
            step?.status !== patch.status)
        )
          return t('itemsNoStep', { title: row.title })
        // The lane of the card changes with its status.
        const { status, ...others } = patch
        const rest = others.values ? valuesOf(row, others, batch) : {}
        return typeof rest === 'string'
          ? rest
          : {
              recordId: id,
              revision: row.revision,
              change: { ...rest, ...(step ?? { status }) },
            }
      }
    }
    const change = valuesOf(row, patch, batch)
    return typeof change === 'string'
      ? change
      : { recordId: id, revision: row.revision, change }
  }
  function valuesOf(
    row: RecordRow,
    patch: WorkItemChange['patch'],
    batch: boolean,
  ): RecordChange | string {
    const refusal = denied(row, patch, batch)
    if (readOnly || refusal === 'forbidden') return refusalText('forbidden')
    if (refusal === 'step') return t('itemsNoStep', { title: row.title })
    const change = toRecordChange(
      { record: row, fields: type.fields },
      type,
      patch,
    )
    if (change === 'moved') return t('stepMoved')
    return change ?? t('itemsBothDates')
  }
  // Both acceptance and refusal can change a row's place, values, workflow and rights.
  async function reread(ids: readonly string[]) {
    for (const recordId of ids) {
      const place = { projectId, recordId }
      void refreshAnswer(recordKey(place))
      void refreshAnswer({ kind: 'detail', name: historyName(place) })
    }
    await list.refresh()
  }
  async function refused(message: string, ids: readonly string[]) {
    for (const id of ids) chainOf(id).move(undefined)
    await reread(ids)
    return message
  }
  async function sendOne(one: WorkItemChange, card?: CardSave) {
    const edit = editOf(one, false, card)
    if (typeof edit === 'string') return refused(edit, [one.id])
    const { recordId, revision, change } = edit
    const result = await api.change({ projectId, recordId }, revision, change)
    if (typeof result === 'string')
      return refused(refusalText(result), [recordId])
    chainOf(recordId).move(result.revision)
    await reread([recordId])
    return
  }
  // The items of one request change together or not at all.
  async function sendAll(changes: readonly WorkItemChange[], card?: CardSave) {
    const edits: RecordEdit[] = []
    for (const one of changes) {
      const edit = editOf(one, true, card)
      if (typeof edit === 'string') return refused(edit, [one.id])
      edits.push(edit)
    }
    const revision = list.newest()?.configRevision
    const ids = edits.map(({ recordId }) => recordId)
    if (revision === undefined) return refused(refusalText('stale'), ids)
    const result = await api.changeAll(
      projectId,
      revision,
      edits,
      card?.placement,
      card?.archiveIds,
    )
    if (result === 'placement') return refused(t('itemsStalePlace'), ids)
    if (typeof result === 'string') return refused(refusalText(result), ids)
    for (const { id, revision } of result) {
      chainOf(id).move(revision)
      // A later group may still move a row outside the visible windows.
      const row = changing.get(id)
      if (row) changing.set(id, { ...row, revision })
    }
    await reread(result.map(({ id }) => id))
    return
  }
  // An item that has the status already keeps it.
  function realOf(changes: readonly WorkItemChange[]) {
    return changes.flatMap(({ id, patch }) => {
      const { status, ...rest } = patch
      if (status === undefined || status !== rowOf(id)?.status)
        return [{ id, patch }]
      return Object.keys(rest).length > 0 ? [{ id, patch: rest }] : []
    })
  }
  async function send(
    changes: readonly WorkItemChange[],
    batch: boolean,
    card?: CardSave,
  ): Promise<string | WorkItemRefusal | undefined> {
    const real = card ? changes : realOf(changes)
    if (real.length === 0) return
    // Nothing is sent when the reason to refuse one of them is known here.
    for (const one of real) {
      const edit = editOf(one, batch, card)
      if (typeof edit === 'string') return refused(edit, [one.id])
    }
    const saved: WorkItemChange[] = []
    for (const group of batch ? batches(real) : [real]) {
      const [only] = group
      const reason =
        only && !batch ? await sendOne(only, card) : await sendAll(group, card)
      if (reason !== undefined)
        return saved.length > 0 ? { reason, saved } : reason
      saved.push(...group)
    }
    return
  }
  async function save(
    changes: readonly WorkItemChange[],
    // The rows of a large selection, which the session does not keep for long.
    rows: readonly RecordRow[] = [],
    card?: CardSave,
  ) {
    const read = new Map(rows.map((row) => [row.id, row]))
    setWaiting((current) => [...current, ...changes])
    for (const { id } of changes) {
      // A newer cached answer must not replace the revision the person acted on.
      const row = visible(id) ?? read.get(id) ?? list.get(id)
      if (row && !changing.has(id)) changing.set(id, row)
      chainOf(id).join(row?.revision)
    }
    return enqueue(() =>
      send(
        changes,
        changes.length > 1 ||
          (card ? card.placement !== undefined : rows.length > 0),
        card,
      ),
    ).finally(() => {
      for (const { id } of changes)
        if (chainOf(id).leave() === 0) {
          changing.delete(id)
          chains.delete(id)
        }
      setWaiting((current) => current.filter((one) => !changes.includes(one)))
    })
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
    selection: async (selection, current) => {
      const picked = await selectedRows(list, selection, current)
      const moves = unfinished(picked)
      return {
        toFinish:
          done && moves.every((row) => canMove(row, done.id, true))
            ? moves.length
            : 0,
        mine:
          type.isTask &&
          picked.length > 0 &&
          picked.every(
            (row) => row.actions.batchUpdate && writable(row, task.owner),
          ),
      }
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
    changeAll: async (
      selection: GridSelection,
      patch: WorkItemChange['patch'],
    ) => {
      const picked = await selectedRows(list, selection)
      const affected = patch.status === undefined ? picked : unfinished(picked)
      const refusal = await save(
        affected.map(({ id }) => ({ id, patch })),
        picked,
      )
      return typeof refusal === 'object' ? refusal.reason : refusal
    },
  }
}
