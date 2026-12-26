import type { BoardList, BoardMove, BoardTargets } from '@aster/board'
import { useMessages } from '@aster/i18n/work-items'
import { useOnScreen } from '@aster/platform'
import { useEffect, useState } from 'react'
import type { RecordChange, RecordPlacement, RecordRow } from '../record/api'
import type {
  WorkItem,
  WorkItemBoard,
  WorkItemChange,
  WorkItemRefusal,
  WorkItemSchema,
} from '../types'
import { useRefusalToast } from '../use-saves'
import {
  cardChanges,
  gainsCard,
  mostMoved,
  moveTargets,
  placementOf,
  replaceValue,
  together,
  type CardSave,
  type Origin,
} from './move'
import type { MovePrompt } from './move-dialog'
import type { RecordWindows } from './use-windows'

type Source = {
  list: RecordWindows
  schema: WorkItemSchema
  field: string
  lane: string | undefined
  limits: ReadonlyMap<string, number>
  projectId: string
  readOnly: boolean
  sorted: boolean
  shown: (row: RecordRow) => WorkItem
  save: (
    changes: readonly WorkItemChange[],
    rows: readonly RecordRow[],
    card: CardSave,
  ) => Promise<string | WorkItemRefusal | undefined>
  rank: (
    ids: readonly string[],
    placement: RecordPlacement,
  ) => Promise<string | undefined>
}

const cancelled = Symbol('cancelled')

export function useRecordBoard({
  list,
  schema,
  field,
  lane,
  limits,
  projectId,
  readOnly,
  sorted,
  shown,
  save,
  rank,
}: Source) {
  const t = useMessages()
  const present = useOnScreen()
  const report = useRefusalToast(t('itemsNotMoved'))
  const [prompt, setPrompt] = useState<MovePrompt>()
  const definition = schema.fields.find((one) => one.id === field)
  const laneField = schema.fields.find((one) => one.id === lane)
  const columns = new Map(list.columns.map((column) => [column.id, column]))
  const lanes = new Map(list.lanes?.map((one) => [one.id, one]))
  // Where each item comes from, by its column and by its lane.
  function origins(
    ids: readonly string[],
    from?: ReadonlyMap<string, BoardList>,
  ) {
    const byColumn: Origin[] = []
    const byLane: Origin[] = []
    for (const id of ids) {
      const row = list.visible(id) ?? list.get(id)
      const source = from?.get(id) ?? list.cardAt(id)
      const column = source && columns.get(source.columnId)
      if (!row || !column) return { byColumn: [], byLane: [] }
      const { values } = shown(row)
      byColumn.push({ row, from: column, value: values.get(field) })
      if (!laneField) continue
      const place = lanes.get(source.laneId ?? '')
      if (!place) return { byColumn: [], byLane: [] }
      byLane.push({ row, from: place, value: values.get(laneField.id) })
    }
    return { byColumn, byLane }
  }
  function targetsOf(
    ids: readonly string[],
    from?: ReadonlyMap<string, BoardList>,
  ): BoardTargets {
    const { byColumn, byLane } = origins(ids, from)
    const targets = moveTargets(field, list.columns, byColumn, sorted, t)
    return laneField && list.lanes
      ? {
          ...targets,
          lanes: moveTargets(laneField.id, list.lanes, byLane, sorted, t)
            .columns,
        }
      : targets
  }
  useEffect(() => {
    if (!prompt) return
    return () => {
      if (prompt.kind === 'archive') prompt.answer(false)
      else prompt.answer(undefined)
    }
  }, [prompt, list.key, readOnly])
  async function proceed(move: BoardMove) {
    if (readOnly || prompt) return t('recordForbidden')
    const {
      cardIds,
      to: { columnId, laneId },
    } = move
    const to = columns.get(columnId)
    const toLane = laneId === undefined ? undefined : lanes.get(laneId)
    const { byColumn: moving, byLane } = origins(cardIds, move.from)
    if (!to || cardIds.length === 0 || (laneId !== undefined && !toLane))
      return t('placeGone')
    const steps = cardChanges(moving, definition, to)
    const { forms, archiveIds } = steps
    const crossing = toLane
      ? cardChanges(byLane, laneField, toLane).changes
      : []
    const targets = targetsOf(cardIds, move.from)
    const wanted = [
      // The place in its own column can be refused while the lane is another one.
      crossing.length > 0 && steps.changes.length === 0
        ? 'allowed'
        : targets.columns.get(columnId),
      laneId !== undefined && crossing.length > 0
        ? targets.lanes?.get(laneId)
        : 'allowed',
    ]
    for (const target of wanted)
      if (target !== 'allowed') return target?.reason ?? t('recordForbidden')
    // The server changes several items by status or by value, not both at once.
    if (cardIds.length > 1 && steps.changes.length > 0 && crossing.length > 0)
      return t('itemsMoveOneWay')
    const changes = together([...steps.changes, ...crossing])
    const rows = moving.map(({ row }) => row)
    const revisions = new Map(rows.map(({ id, revision }) => [id, revision]))
    const answers = new Map<string, RecordChange>()
    if (archiveIds.length > 0) {
      const confirmed = await new Promise<boolean>((answer) => {
        setPrompt({ kind: 'archive', count: archiveIds.length, answer })
      })
      setPrompt(undefined)
      if (!confirmed || !present()) return cancelled
    }
    for (const recordId of forms) {
      const revision = revisions.get(recordId)
      const status = to.value
      if (revision === undefined || status === undefined) return t('stepMoved')
      const step = await new Promise<RecordChange | undefined>((answer) => {
        setPrompt({
          kind: 'step',
          place: { projectId, recordId },
          revision,
          to: status,
          answer,
        })
      })
      setPrompt(undefined)
      if (!step || !present()) return cancelled
      answers.set(recordId, step)
    }
    const reorder = changes.length === 0
    // Only a batch of workflow steps can include placement with a change of value.
    const placeable =
      field === 'status' &&
      crossing.length === 0 &&
      changes.length === rows.length &&
      rows.every((row) => row.batchAllowed && row.actions.batchUpdate)
    // Cards that stay in their own lanes have no common neighbor.
    const [first] = byLane
    const shared =
      laneId ??
      (byLane.every(({ from }) => from.id === first?.from.id)
        ? first?.from.id
        : undefined)
    const at =
      shared === undefined ? { columnId } : { columnId, laneId: shared }
    const count =
      shared === undefined ? to.count : lanes.get(shared)?.counts.get(columnId)
    const placement =
      !sorted && (reorder || placeable) && !(list.lanes && shared === undefined)
        ? await placementOf(move, count ?? 0, (start, end) =>
            list.cards(at, start, end),
          )
        : undefined
    if (!present()) return cancelled
    if (reorder) {
      if (!placement) return t('itemsStalePlace')
      return rank(cardIds, placement)
    }
    const result = await save(changes, rows, {
      placement,
      archiveIds,
      revisions,
      steps: answers,
    })
    return typeof result === 'object' ? result.reason : result
  }
  const board: WorkItemBoard = {
    key: list.key,
    revision: list.revision,
    itemCount: list.total,
    columns: list.columns.map((column) => ({
      ...column,
      limit: limits.get(column.value ?? ''),
    })),
    lanes: list.lanes,
    laneField: laneField?.id,
    field,
    sorted,
    readOnly,
    selectionLimit: { count: mostMoved, reason: t('itemsMoveLimit') },
    item: (at, index) => {
      const row = list.card(at, index)
      return row && shown(row)
    },
    ids: async (at, start, end) =>
      (await list.cards(at, start, end)).map(({ id }) => id),
    locate: list.cardAt,
    onRangeChange: list.onCards,
    addsCard: (id, destination, source) => {
      const row = list.visible(id)
      const from = columns.get(source.columnId)
      const to = columns.get(destination.columnId)
      if (!row || !from || !to) return true
      const { values } = shown(row)
      if (!laneField) return gainsCard(values.get(field), from, to)
      const fromLane = lanes.get(source.laneId ?? '')
      const toLane = lanes.get(destination.laneId ?? '')
      return fromLane && toLane && from.id === to.id
        ? gainsCard(values.get(laneField.id), fromLane, toLane)
        : true
    },
    targets: (ids, _signal, from) => Promise.resolve(targetsOf(ids, from)),
    onMove: (move, settle) => {
      void proceed(move).then(
        (outcome) => {
          if (!present()) return
          settle(outcome === undefined ? 'accepted' : 'refused')
          if (typeof outcome === 'string') void report(Promise.resolve(outcome))
        },
        () => {
          if (!present()) return
          settle('refused')
          void report(Promise.resolve(t('recordFailed')))
        },
      )
    },
  }
  // The value that a new item gets from the place where somebody started it.
  function preset({ columnId = '', laneId = '' }: Partial<BoardList>) {
    const [at, target] = laneField
      ? [lanes.get(laneId), laneField]
      : [columns.get(columnId), definition]
    if (!target || at?.addable !== true) return
    return {
      id: target.id,
      value: replaceValue(target, undefined, undefined, at.value),
    }
  }
  return { board, prompt, preset }
}
