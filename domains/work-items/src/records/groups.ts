import type { Translate } from '../fields/kind'
import { flagsOf } from '../fields/choices'
import type {
  RecordGroup,
  RecordGroups,
  RecordMember,
  RecordType,
} from '../record/api'
import { statusHue } from '../record/hues'
import type { WorkItemField, WorkItemGroup, WorkItemSchema } from '../types'

export type Group = WorkItemGroup & { readonly accepts: boolean }
type Choice = {
  readonly id: string
  readonly label: string
  readonly hue?: Group['hue']
  readonly disabled?: boolean | undefined
}

function configured(
  type: RecordType,
  schema: WorkItemSchema,
  field: WorkItemField | undefined,
  id: string,
  members: readonly RecordMember[],
  t: Translate,
): readonly Choice[] {
  if (id === 'status') return schema.statuses
  if (id === 'type') return [{ id: type.id, label: type.name }]
  switch (field?.type.kind) {
    case 'options':
      return field.type.options
    case 'person':
      return members
        .map(({ id, name }) => ({ id, label: name }))
        .toSorted((a, b) => a.label.localeCompare(b.label))
    case 'flag': {
      const { on, off } = flagsOf(t)
      return [
        { ...on, id: 'true' },
        { ...off, id: 'false' },
      ]
    }
    // The items themselves tell which tags there are.
    case 'tags':
    case 'text':
    case 'number':
    case 'date':
    case 'dateRange':
    case 'files':
    case undefined:
      return []
  }
}

// A tag can be any word, including a label used for the empty group.
function groupId(key: string | undefined) {
  return JSON.stringify(key ?? null)
}

export function columnsOf(
  type: RecordType,
  schema: WorkItemSchema,
  id: string,
  members: readonly RecordMember[],
  groups: readonly RecordGroup[],
  t: Translate,
): Group[] {
  const field = schema.fields.find((one) => one.id === id)
  const counts = new Map(groups.map((one) => [one.key, one]))
  const result: Group[] = []
  function put(key: string, choice?: Choice) {
    const counted = counts.get(key)
    counts.delete(key)
    if (!counted && choice?.disabled === true) return
    const accepts =
      id === 'status' ||
      field?.type.kind === 'tags' ||
      (choice !== undefined && choice.disabled !== true)
    const status = counted?.statusCategory
    result.push({
      id: groupId(key),
      value: key,
      blank: false,
      accepts,
      addable: id !== 'status' && accepts,
      title: counted?.statusName ?? choice?.label ?? key,
      count: counted?.count ?? 0,
      hue:
        status === undefined
          ? choice?.hue
          : statusHue(counted?.statusColor, status),
    })
  }
  for (const choice of configured(type, schema, field, id, members, t))
    put(choice.id, choice)
  // Pinned statuses, retired values and departed people survive while used.
  for (const key of counts.keys()) if (key !== undefined) put(key)
  const empty = counts.get(undefined)
  if (empty || (field && field.required !== true))
    result.push({
      id: groupId(undefined),
      blank: true,
      accepts: field !== undefined && field.required !== true,
      addable: field !== undefined && field.required !== true,
      title: t(
        field?.type.kind === 'person' ? 'boardUnassigned' : 'itemsNoValue',
      ),
      count: empty?.count ?? 0,
    })
  return result
}

export type Lane = Group & {
  readonly counts: ReadonlyMap<string, number>
}

// A project can have hundreds of people, so only those with work get a lane.
export function lanesOf(
  type: RecordType,
  schema: WorkItemSchema,
  id: string,
  members: readonly RecordMember[],
  { swimlanes = [], cells = [] }: RecordGroups,
  t: Translate,
): Lane[] {
  const counts = new Map<string, Map<string, number>>()
  for (const { statusId, laneKey, count } of cells) {
    const lane = groupId(laneKey)
    const row = counts.get(lane) ?? new Map<string, number>()
    counts.set(lane, row.set(groupId(statusId), count))
  }
  const field = schema.fields.find((one) => one.id === id)
  return columnsOf(type, schema, id, members, swimlanes, t).flatMap((lane) =>
    lane.count > 0 || field?.type.kind !== 'person'
      ? [{ ...lane, counts: counts.get(lane.id) ?? new Map<string, number>() }]
      : [],
  )
}

export type GroupRange = { readonly start: number; readonly end: number }

// Only the headings and their offsets are materialized, even for a six-figure list.
export function groupLayout(
  groups: readonly Group[],
  closed: readonly string[],
) {
  let size = 0
  let position = 0
  const headings = groups.flatMap((group) => {
    if (group.count === 0) return []
    const collapsed = closed.includes(group.id)
    const head = { group, collapsed, index: size, position }
    size += 1 + (collapsed ? 0 : group.count)
    position += group.count
    return [head]
  })
  function at(index: number) {
    if (index < 0 || index >= size) return
    let low = 0
    let high = headings.length
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if ((headings.at(middle)?.index ?? Infinity) <= index) low = middle + 1
      else high = middle
    }
    return headings.at(low - 1)
  }
  function ranges(start: number, end: number) {
    return headings.flatMap(({ group, collapsed, index }) => {
      const first = Math.max(0, start - index - 1)
      const last = Math.min(group.count, end - index - 1)
      return collapsed || first >= last
        ? []
        : [{ id: group.id, start: first, end: last }]
    })
  }
  return { headings, size, at, ranges }
}
