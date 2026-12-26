import type { BoardMove, BoardTargets } from '@aster/board'
import type { Translate } from '../fields/kind'
import type { RecordChange, RecordPlacement, RecordRow } from '../record/api'
import type { WorkItemChange, WorkItemField, WorkItemValue } from '../types'
import { idsIn, idsValue } from '../values'
import type { Group } from './groups'
import { allowedStep, writable } from './rights'

export const mostMoved = 50

type StepAnswers = ReadonlyMap<string, RecordChange>
export type CardSave = {
  readonly placement: RecordPlacement | undefined
  readonly archiveIds: readonly string[]
  readonly steps: StepAnswers
  readonly revisions: ReadonlyMap<string, string>
}

export type Origin = {
  readonly row: RecordRow
  readonly from: Group
  readonly value: WorkItemValue | undefined
}

// A member, choice or tag can appear beside others. Only the dragged occurrence changes.
export function replaceValue(
  field: WorkItemField,
  before: WorkItemValue | undefined,
  source: string | undefined,
  destination: string | undefined,
): WorkItemValue | undefined {
  if (field.type.kind === 'flag')
    return destination === undefined
      ? undefined
      : { kind: 'flag', on: destination === 'true' }
  const ids = idsIn(before)
  const other = ids.filter((id) => id !== source)
  if (destination === undefined || other.includes(destination))
    return idsValue(other)
  const index = source === undefined ? -1 : ids.indexOf(source)
  return idsValue(
    index < 0 ? [...other, destination] : ids.with(index, destination),
  )
}

export function gainsCard(
  value: WorkItemValue | undefined,
  source: Group,
  destination: Group,
) {
  if (source.id === destination.id) return true
  const ids = idsIn(value)
  return destination.value === undefined
    ? ids.every((id) => id === source.value)
    : !ids.includes(destination.value)
}

export function moveTargets(
  field: string,
  groups: readonly Group[],
  origins: readonly Origin[],
  sorted: boolean,
  t: Translate,
): BoardTargets {
  const blocked =
    origins.length === 0
      ? t('placeGone')
      : origins.length > mostMoved
        ? t('itemsMoveLimit')
        : origins.some(({ row }) => row.hasNodeFlow === true)
          ? t('itemsNodeMove')
          : undefined
  const rankReason = blocked ?? (sorted ? t('itemsSortedOrder') : undefined)
  function reason(to: Group) {
    if (blocked !== undefined) return blocked
    const changes = origins.filter(({ from }) => from.id !== to.id)
    if (changes.length === 0) return rankReason
    if (!to.accepts) return t('itemsRetiredGroup')
    const batch = changes.length > 1
    for (const { row } of changes) {
      if (field === 'status') {
        if (to.value === undefined || !allowedStep(row, to.value, batch))
          return t('itemsNoStep', { title: row.title })
      } else if (!writable(row, field) || (batch && !row.actions.batchUpdate))
        return t('recordForbidden')
    }
    return
  }
  return {
    rankReason,
    columns: new Map(
      groups.map((group) => {
        const message = reason(group)
        return [
          group.id,
          message === undefined ? 'allowed' : { reason: message },
        ]
      }),
    ),
  }
}

export function cardChanges(
  origins: readonly Origin[],
  field: WorkItemField | undefined,
  to: Group,
) {
  const changes: WorkItemChange[] = []
  const archiveIds: string[] = []
  const forms: string[] = []
  for (const { row, from, value } of origins) {
    if (from.id === to.id) continue
    const { id } = row
    if (field) {
      const next = replaceValue(field, value, from.value, to.value)
      changes.push({ id, patch: { values: new Map([[field.id, next]]) } })
    } else if (to.value !== undefined) {
      const target = row.targets.find(({ status }) => status === to.value)
      if (target?.willArchive === true) archiveIds.push(id)
      if (target?.hasForm === true || target?.requiresForm === true)
        forms.push(id)
      changes.push({ id, patch: { status: to.value } })
    }
  }
  return { changes, forms, archiveIds }
}

// One change for each item, also when it goes to another column and another lane.
export function together(changes: readonly WorkItemChange[]) {
  const all = new Map<string, WorkItemChange>()
  for (const { id, patch } of changes)
    all.set(id, { id, patch: { ...all.get(id)?.patch, ...patch } })
  return [...all.values()]
}

// The project has one order. A visible gap needs just one neighboring record.
export async function placementOf(
  { place, cardIds }: BoardMove,
  count: number,
  read: (start: number, end: number) => Promise<readonly RecordRow[]>,
): Promise<RecordPlacement | undefined> {
  if (place.kind === 'sorted' || count === 0) return
  if (place.kind === 'between') {
    if (place.before !== undefined && !cardIds.includes(place.before))
      return { beforeId: place.before }
    if (place.after !== undefined && !cardIds.includes(place.after))
      return { afterId: place.after }
    return
  }
  // At most one more than the moving set is needed to find a stationary anchor.
  const first = place.kind === 'start'
  const length = Math.min(count, cardIds.length + 1)
  const edge = await read(first ? 0 : count - length, first ? length : count)
  const anchor = (first ? edge : edge.toReversed()).find(
    ({ id }) => !cardIds.includes(id),
  )
  if (!anchor) return
  return first ? { beforeId: anchor.id } : { afterId: anchor.id }
}
