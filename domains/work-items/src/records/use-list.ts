import type { GridSelection } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import { useQueue, useRefreshOf, useWindows } from '@aster/platform'
import { useState } from 'react'
import type {
  RecordEdit,
  RecordPart,
  RecordQuestion,
  RecordRefusal,
  RecordRow,
  RecordListApi,
  RecordsApi,
  RecordSnapshot,
  RecordType,
} from '../record/api'
import {
  applyPatch,
  describeRow,
  toRecordChange,
  type RecordItem,
} from '../record/definition'
import { createRow } from '../record/row'
import { historyName, recordReading, useRefusals } from '../record/use-record'
import type {
  WorkItem,
  WorkItemChange,
  WorkItemRefusal,
  WorkItemRows,
} from '../types'

const windowSize = 100

// A row keeps its item for as long as the server says the same about it.
const items = new WeakMap<RecordType, WeakMap<RecordRow, RecordItem>>()
function itemOf(row: RecordRow, type: RecordType) {
  const known = items.get(type) ?? new WeakMap<RecordRow, RecordItem>()
  items.set(type, known)
  const item = known.get(row) ?? describeRow(row, type)
  known.set(row, item)
  return item
}

function ignore() {
  return undefined
}

// A row after a change. Its rights come with the next reading.
function savedRow(
  row: RecordRow,
  { displayCode, title, status, values, assigneeIds, revision }: RecordSnapshot,
): RecordRow {
  return {
    ...row,
    ...(displayCode !== undefined && { displayCode }),
    title,
    status,
    values,
    assigneeIds,
    revision,
  }
}

function editedRow(
  row: RecordRow,
  { title, status, values = {}, assigneeIds }: RecordEdit['change'],
  revision = row.revision,
): RecordRow {
  const next = new Map(Object.entries(row.values))
  for (const [id, value] of Object.entries(values))
    if (value === null) next.delete(id)
    else next.set(id, value)
  return {
    ...row,
    title: title ?? row.title,
    status: status ?? row.status,
    values: Object.fromEntries(next),
    assigneeIds: assigneeIds ?? row.assigneeIds,
    revision,
  }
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
  opened,
  readOnly,
}: {
  api: RecordsApi & RecordListApi
  projectId: string
  type: RecordType
  question: RecordQuestion
  opened: string | undefined
  readOnly: boolean
}) {
  const t = useMessages()
  const refusalText = useRefusals()
  const enqueue = useQueue()
  const refreshAnswer = useRefreshOf()
  const [chains] = useState(
    () => new Map<string, ReturnType<typeof createRow>>(),
  )
  // The rows that change at the moment. The session may drop them before it is their turn.
  const [changing] = useState(() => new Map<string, RecordRow>())
  const [waiting, setWaiting] = useState<readonly WorkItemChange[]>([])
  const list = useWindows<RecordRow, RecordQuestion, RecordPart>({
    list: ['records', projectId, type.id],
    question,
    size: windowSize,
    read: (of, offset, signal) =>
      api.query(of, { offset, limit: windowSize }, signal),
    opened,
    place: api.locate,
  })
  const total = list.latest?.total ?? 0
  function rowOf(id: string) {
    return list.get(id) ?? changing.get(id)
  }
  function shown(row: RecordRow): WorkItem {
    const item = waiting
      .filter(({ id }) => id === row.id)
      .reduce(
        (current, { patch }) => applyPatch(current, patch),
        itemOf(row, type),
      )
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
  function editOf({ id, patch }: WorkItemChange): RecordEdit | string {
    const row = rowOf(id)
    if (!row) return t('placeGone')
    const { status } = patch
    // An older item can follow another workflow, which only the server knows.
    const steps =
      row.hasNewWorkflowVersion === true
        ? undefined
        : type.workflow?.transitions
    if (
      status !== undefined &&
      steps &&
      !steps.some(({ from, to }) => from === row.status && to === status)
    )
      return t('itemsNoStep', { title: row.title })
    const change = toRecordChange(
      { record: row, fields: type.fields },
      type,
      patch,
    )
    if (change === 'moved') return t('stepMoved')
    if (!change) return t('itemsBothDates')
    // Somebody else changed it since the person decided.
    if (chainOf(id).read() !== row.revision) return refusalText('stale')
    return { recordId: id, revision: row.revision, change }
  }
  async function refused(refusal: RecordRefusal, ids: readonly string[]) {
    if (refusal === 'stale' || refusal === 'gone') {
      for (const id of ids) chainOf(id).move(undefined)
      await list.refresh()
    }
    return refusalText(refusal)
  }
  // The places in the order can be other ones now.
  function accept(changed: ReadonlyMap<string, (row: RecordRow) => RecordRow>) {
    void list.change((row) => changed.get(row.id)?.(row) ?? row)
    for (const [recordId, update] of changed) {
      const row = changing.get(recordId)
      if (row) changing.set(recordId, update(row))
      const place = { projectId, recordId }
      void refreshAnswer(recordReading(api, place))
      void refreshAnswer({ kind: 'detail', name: historyName(place) })
    }
  }
  async function sendOne(one: WorkItemChange) {
    const edit = editOf(one)
    if (typeof edit === 'string') return edit
    const { recordId, revision, change } = edit
    const result = await api.change({ projectId, recordId }, revision, change)
    if (typeof result === 'string') return refused(result, [recordId])
    chainOf(recordId).move(result.revision)
    accept(new Map([[recordId, (row) => savedRow(row, result)]]))
    return
  }
  // The items of one request change together or not at all.
  async function sendAll(changes: readonly WorkItemChange[]) {
    const edits: RecordEdit[] = []
    for (const one of changes) {
      const edit = editOf(one)
      if (typeof edit === 'string') return edit
      edits.push(edit)
    }
    const result = await api.changeAll(
      projectId,
      list.newest()?.configRevision ?? 0,
      edits,
    )
    if (typeof result === 'string')
      return refused(
        result,
        edits.map(({ recordId }) => recordId),
      )
    const revisions = new Map(result.map(({ id, revision }) => [id, revision]))
    accept(
      new Map(
        edits.map(({ recordId, change }) => {
          const revision = revisions.get(recordId)
          chainOf(recordId).move(revision)
          return [recordId, (row) => editedRow(row, change, revision)]
        }),
      ),
    )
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
  ): Promise<string | WorkItemRefusal | undefined> {
    const real = realOf(changes)
    // Nothing is sent when the reason to refuse one of them is known here.
    for (const one of real) {
      const edit = editOf(one)
      if (typeof edit === 'string') return edit
    }
    const saved: WorkItemChange[] = []
    for (const group of real.length === 1 ? [real] : batches(real)) {
      const [only] = group
      const reason =
        only && group.length === 1 ? await sendOne(only) : await sendAll(group)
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
  ) {
    const read = new Map(rows.map((row) => [row.id, row]))
    setWaiting((current) => [...current, ...changes])
    for (const { id } of changes) {
      const row = list.get(id) ?? read.get(id)
      if (row && !changing.has(id)) changing.set(id, row)
      chainOf(id).join(row?.revision)
    }
    try {
      return await enqueue(() => send(changes))
    } finally {
      for (const { id } of changes)
        if (chainOf(id).leave() === 0) changing.delete(id)
      setWaiting((current) => current.filter((one) => !changes.includes(one)))
    }
  }
  async function chosen(selection: GridSelection) {
    if (selection.mode === 'some') {
      const ids = Array.from(selection.ids)
      const rows = ids.flatMap((id) => list.get(id) ?? [])
      if (rows.length === ids.length) return rows
    }
    // The session does not have every row at hand.
    const all = await list.range(0, total)
    return all.filter(({ id }) =>
      selection.mode === 'some'
        ? selection.ids.has(id)
        : !selection.except.has(id),
    )
  }
  const rows: WorkItemRows = {
    key: list.key,
    revision: list.revision,
    rowCount: total,
    itemCount: total,
    row: (index) => {
      const row = list.item(index)
      return (
        row && {
          kind: 'item',
          id: row.id,
          row: shown(row),
          expanded: false,
          depth: 0,
          expandable: false,
        }
      )
    },
    position: (index) => index + 1,
    ids: async (start, end) =>
      (await list.range(start, end)).map(({ id }) => id),
    locate: list.locate,
    onRangeChange: list.onRangeChange,
    onGroupToggle: ignore,
  }
  return {
    rows,
    answered: list.shown !== undefined,
    busy: list.busy,
    onRetry: list.onRetry,
    refresh: list.refresh,
    save,
    // Goes up when somebody changes the types of the project.
    configRevision: list.latest?.configRevision,
    changeAll: async (
      selection: GridSelection,
      patch: WorkItemChange['patch'],
    ) => {
      const picked = await chosen(selection)
      const refusal = await save(
        picked.map(({ id }) => ({ id, patch })),
        picked,
      )
      return typeof refusal === 'object' ? refusal.reason : refusal
    },
  }
}
