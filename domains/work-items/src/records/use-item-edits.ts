import { useMessages } from '@aster/i18n/work-items'
import { useRefreshOf, type useQueue } from '@aster/platform'
import { useState } from 'react'
import type {
  RecordChange,
  RecordEdit,
  RecordListApi,
  RecordsApi,
  RecordRow,
  RecordType,
} from '../record/api'
import { toRecordChange } from '../record/definition'
import { createRow } from '../record/row'
import { historyName, recordKey, useRefusals } from '../record/use-record'
import type { WorkItemChange, WorkItemRefusal } from '../types'
import type { CardSave } from './move'
import { allowedStep, denied } from './rights'
import type { RecordWindows } from './use-windows'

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

// Inline edits, paste and card moves share the same revision chain.
export function useItemEdits(
  api: RecordListApi & Pick<RecordsApi, 'change'>,
  type: RecordType,
  projectId: string,
  list: RecordWindows,
  readOnly: boolean,
  enqueue: ReturnType<typeof useQueue>,
) {
  const t = useMessages()
  const refusalText = useRefusals()
  const { visible } = list
  const refreshAnswer = useRefreshOf()
  const [chains] = useState(
    () => new Map<string, ReturnType<typeof createRow>>(),
  )
  // The rows that change at the moment. The session may drop them before it is their turn.
  const [changing] = useState(() => new Map<string, RecordRow>())
  const [waiting, setWaiting] = useState<readonly WorkItemChange[]>([])
  function rowOf(id: string) {
    return list.get(id) ?? changing.get(id)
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
  return { save, waiting }
}
