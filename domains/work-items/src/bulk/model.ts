import type {
  BackgroundInput,
  BatchInput,
  BatchPreview,
  BatchItem,
  BatchSelection,
} from './api'
import { toRecordChange } from '../record/definition'
import { task, fieldPrefix } from '../record/names'
import type { RecordType, RecordRow } from '../record/api'
import type { FieldValues } from '../values'

export const reference = ({ id, revision }: BatchItem) => ({ id, revision })

export function fixedSelection(
  selection: BatchSelection,
  total: number,
  revision: string | undefined,
) {
  if (selection.total > 5000) return 'bulkTooMany'
  if (
    selection.total !== total ||
    selection.items.length !== total ||
    selection.viewRevision !== revision
  )
    return 'bulkChangedElsewhere'
  return new Map(selection.items.map(({ id, revision }) => [id, revision]))
}

export function editInput(
  type: RecordType,
  rows: readonly RecordRow[],
  expectedConfigRevision: number,
  values: FieldValues,
): BatchInput | undefined {
  if (!rows.length || !values.size) return
  const fields = new Set(type.fields.map((field) => fieldPrefix + field.id))
  if (type.isTask) for (const id of Object.values(task)) fields.add(id)
  for (const id of values.keys()) if (!fields.has(id)) return
  const items = []
  for (const row of rows) {
    const change = toRecordChange({ record: row, fields: type.fields }, type, {
      values,
    })
    if (
      change === undefined ||
      change === 'moved' ||
      Object.keys(change).length === 0
    )
      return
    items.push({ ...reference(row), ...change })
  }
  return { action: 'update', expectedConfigRevision, items }
}

export function fieldName(
  error: { fieldId?: string; property?: string },
  fields: readonly { id: string; name: string }[],
) {
  const id =
    error.fieldId !== undefined
      ? fieldPrefix + error.fieldId
      : error.property === 'assignees'
        ? task.owner
        : error.property === 'schedule'
          ? task.schedule
          : undefined
  return fields.find((field) => field.id === id)?.name
}

export const directLimit = 50
export function limits(input: BatchInput) {
  if (input.items.length > 5000) return 'bulkTooMany'
  if (input.items.length <= (input.action === 'update' ? 500 : directLimit))
    return
  if (
    input.action === 'node' ||
    input.action === 'restore' ||
    input.action === 'recover'
  )
    return 'bulkDirectOnly'
  return 'background'
}

// A job takes exactly one change for all its items. Never replace a different estimate or form answer.
export function background(input: BatchInput): BackgroundInput | undefined {
  const base = {
    expectedConfigRevision: input.expectedConfigRevision,
    items: input.items.map(reference),
  }
  const { action } = input
  if (action === 'archive' || action === 'delete') return { ...base, action }
  if (action !== 'update' && action !== 'status') return
  if (action === 'status') {
    const change = shared(input.items)
    return change ? { ...base, action: 'transition', ...change } : undefined
  }
  if ('values' in input || 'schedule' in input || 'assigneeIds' in input)
    return { ...input, items: base.items }
  const change = shared(input.items)
  if (!change || 'title' in change || Object.keys(change).length === 0) return
  return { ...base, action, ...change }
}

function shared<Item extends BatchItem>(items: readonly Item[]) {
  const changes = items.map((item) => {
    const { id: _, revision: __, ...change } = item
    return change
  })
  const [first] = changes
  if (
    !first ||
    changes.some((one) => JSON.stringify(one) !== JSON.stringify(first))
  )
    return
  return first
}

// Show refusals first, then the server's dependency order, then the items left alone.
export function reviewOrder<Item extends BatchItem>(
  items: readonly Item[],
  preview: BatchPreview | undefined,
) {
  const decisions = new Map(preview?.items.map((item) => [item.id, item]))
  const positions = new Map(
    preview?.executionOrder?.map((id, index) => [id, index]),
  )
  function rank({ id }: Item) {
    if (decisions.get(id)?.allowed === false) return -1
    return positions.get(id) ?? items.length
  }
  return {
    decisions,
    positions,
    rows: items.toSorted((a, b) => rank(a) - rank(b)),
  }
}

export function changesIn(preview: BatchPreview) {
  const order = preview.executionOrder
  const changed = preview.canApply
    ? (order ??
      preview.items
        .filter((item) => item.allowed && item.willChange !== false)
        .map((item) => item.id))
    : []
  return new Set(changed)
}

type Applied = {
  readonly items: readonly { readonly id: string; readonly revision?: string }[]
}
// The result may omit a revision once the item is no longer visible.
export function inverse(
  input: BatchInput,
  preview: BatchPreview,
  result: Applied,
): BatchInput | undefined {
  if (input.action !== 'archive' && input.action !== 'delete') return
  const revisions = new Map(
    result.items.map((item) => [item.id, item.revision]),
  )
  const items = []
  for (const id of changesIn(preview)) {
    const revision = revisions.get(id)
    if (revision === undefined) return
    items.push({ id, revision })
  }
  if (!items.length) return
  return {
    action: input.action === 'archive' ? 'restore' : 'recover',
    items,
    expectedConfigRevision: preview.configRevision,
  }
}
