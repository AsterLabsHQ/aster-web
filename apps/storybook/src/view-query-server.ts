import type { BoardList, BoardMove } from '@aster/board'
import type { DisplayRow } from '@aster/grid'
import {
  compareDates,
  dayOfWeek,
  diffDays,
  formatCalendarDate,
  type CalendarDate,
  type SearchSignal,
} from '@aster/ui'
import type {
  FilterCondition,
  FilterPeriod,
  PersonChoice,
  ViewQuery,
  ViewSort,
} from '@aster/view-query'

type Value = string | readonly string[] | CalendarDate

export type WorkItem = {
  readonly id: string
  readonly key: string
  readonly title: string
  readonly status: readonly string[]
  readonly owner: readonly string[]
  readonly priority?: readonly string[] | undefined
  readonly start?: CalendarDate | undefined
  readonly due?: CalendarDate | undefined
  readonly estimate?: string | undefined
  readonly labels: readonly string[]
  // The fields that only some types of work item have.
  readonly other?: ReadonlyMap<string, Value> | undefined
}

type Context = {
  readonly today: CalendarDate
  readonly weekStartsOn: 0 | 1
  readonly me: string
}

function within(
  date: CalendarDate,
  period: FilterPeriod,
  { today, weekStartsOn }: Context,
) {
  const delta = diffDays(today, date)
  if (period.kind !== 'calendar') {
    const distance = period.kind === 'last' ? -delta : delta
    return distance >= 0 && distance < period.days
  }
  if (period.unit === 'month')
    return (
      (date.year - today.year) * 12 + date.month - today.month === period.offset
    )
  const elapsed = (dayOfWeek(today) - weekStartsOn + 7) % 7
  return Math.floor((delta + elapsed) / 7) === period.offset
}

function compareDecimals(a: string, b: string) {
  const [ai, af = ''] = a.split('.')
  const [bi, bf = ''] = b.split('.')
  const precision = Math.max(af.length, bf.length)
  return (
    BigInt((ai ?? '') + af.padEnd(precision, '0')) -
    BigInt((bi ?? '') + bf.padEnd(precision, '0'))
  )
}

export function cell(row: WorkItem, field: string): Value | undefined {
  switch (field) {
    case 'key':
      return row.key
    case 'title':
      return row.title
    case 'status':
      return row.status
    case 'owner':
      return row.owner
    case 'priority':
      return row.priority
    case 'start':
      return row.start
    case 'due':
      return row.due
    case 'estimate':
      return row.estimate
    case 'labels':
      return row.labels
    default:
      return row.other?.get(field)
  }
}

function matches(row: WorkItem, condition: FilterCondition, context: Context) {
  const value = cell(row, condition.fieldId)
  const empty =
    value === undefined ||
    ((typeof value === 'string' || 'length' in value) && value.length === 0)
  const op = condition.operator
  if (op === 'empty') return empty
  if (op === 'notEmpty') return !empty
  if (empty)
    return (
      op === 'notContains' || op === 'isNot' || op === 'ne' || op === 'noneOf'
    )
  if ('text' in condition) {
    if (typeof value !== 'string') return false
    const needle = condition.text.toLowerCase()
    const target = value.toLowerCase()
    switch (condition.operator) {
      case 'is':
        return target === needle
      case 'isNot':
        return target !== needle
      case 'contains':
        return target.includes(needle)
      case 'notContains':
        return !target.includes(needle)
    }
  }
  if ('number' in condition) {
    if (typeof value !== 'string') return false
    const delta = compareDecimals(value, condition.number)
    switch (condition.operator) {
      case 'eq':
        return delta === 0n
      case 'ne':
        return delta !== 0n
      case 'lt':
        return delta < 0n
      case 'lte':
        return delta <= 0n
      case 'gt':
        return delta > 0n
      case 'gte':
        return delta >= 0n
    }
  }
  if ('values' in condition) {
    if (typeof value === 'string' || !('includes' in value)) return false
    const ids = condition.values.map((v) =>
      v.kind === 'me' ? context.me : v.id,
    )
    const has = (id: string) => value.includes(id)
    switch (condition.operator) {
      case 'anyOf':
        return ids.some(has)
      case 'noneOf':
        return !ids.some(has)
      case 'allOf':
        return ids.every(has)
    }
  }
  if (typeof value === 'string' || !('day' in value)) return false
  if ('day' in condition) {
    const day =
      condition.day.kind === 'today' ? context.today : condition.day.date
    const delta = compareDates(value, day)
    switch (condition.operator) {
      case 'on':
        return delta === 0
      case 'before':
        return delta < 0
      case 'after':
        return delta > 0
    }
  }
  if ('start' in condition)
    return (
      compareDates(value, condition.start) >= 0 &&
      compareDates(value, condition.end) <= 0
    )
  return 'period' in condition && within(value, condition.period, context)
}

export function evaluate(
  rows: readonly WorkItem[],
  { filter, text }: Pick<ViewQuery, 'filter' | 'text'>,
  context: Context,
) {
  const needle = text.toLowerCase()
  return rows.filter((row) => {
    if (
      !row.title.toLowerCase().includes(needle) &&
      !row.key.toLowerCase().includes(needle)
    )
      return false
    const test = (condition: FilterCondition) =>
      matches(row, condition, context)
    const combine = (item: (typeof filter.items)[number]) => {
      if (!('conditions' in item)) return test(item)
      return item.match === 'all'
        ? item.conditions.every(test)
        : item.conditions.some(test)
    }
    return (
      filter.items.length === 0 ||
      (filter.match === 'all'
        ? filter.items.every(combine)
        : filter.items.some(combine))
    )
  })
}

function afterPause(deliver: () => void) {
  const timer = setTimeout(deliver, 400)
  return () => {
    clearTimeout(timer)
  }
}

export function requestSetting(
  digest: boolean,
  reply: (accepted: boolean) => void,
) {
  return afterPause(() => {
    reply(!digest)
  })
}

function requestList<T>(read: () => readonly T[], signal: SearchSignal) {
  return new Promise<readonly T[]>((resolve) => {
    if (signal.aborted) {
      resolve([])
      return
    }
    const cancel = afterPause(() => {
      signal.removeEventListener('abort', abort)
      resolve(read())
    })
    function abort() {
      cancel()
      resolve([])
    }
    signal.addEventListener('abort', abort, { once: true })
  })
}

export function requestPeople(
  people: readonly PersonChoice[],
  query: string,
  signal: SearchSignal,
) {
  return requestList(
    () =>
      people.filter((person) =>
        person.label.toLowerCase().includes(query.toLowerCase()),
      ),
    signal,
  )
}

type Entry = { readonly id: string; readonly label: string }
// What the server knows about a field that only some types have.
export type OtherField =
  | { readonly kind: 'number' }
  | {
      readonly kind: 'options'
      readonly multiple: boolean
      readonly choices: readonly Entry[]
    }
type Ordering = {
  readonly statuses: readonly Entry[]
  readonly priorities?: readonly Entry[]
  readonly labels: readonly Entry[]
  readonly other?: ReadonlyMap<string, OtherField> | undefined
  readonly people: readonly Entry[]
  readonly locale: string
  readonly blank: string
  readonly countLabel: (count: number) => string
  readonly joinLabels: (first: string, second: string) => string
}
export type Result = {
  rows: readonly DisplayRow<WorkItem>[]
  itemCount: number
}

// The fields whose choices have an order of their own.
function ranking(id: string, order: Ordering) {
  switch (id) {
    case 'status':
      return order.statuses
    case 'priority':
      return order.priorities
    case 'labels':
      return order.labels
    default: {
      const other = order.other?.get(id)
      return other?.kind === 'options' ? other.choices : undefined
    }
  }
}

function describe(row: WorkItem, id: string, order: Ordering) {
  const value = cell(row, id)
  if (value === undefined) return order.blank
  if (typeof value === 'string') return value === '' ? order.blank : value
  if ('year' in value) return formatCalendarDate(value)
  if (!value.length) return order.blank
  const choices = ranking(id, order) ?? order.people
  return choices
    .filter((c) => value.includes(c.id))
    .map((c) => c.label)
    .reduce(order.joinLabels)
}

function comparator({ fieldId, direction }: ViewSort, order: Ordering) {
  const collator = new Intl.Collator(order.locale)
  const sign = direction === 'ascending' ? 1 : -1
  const ranks = ranking(fieldId, order)
  function empty(value: ReturnType<typeof cell>) {
    return (
      value === undefined ||
      ((typeof value === 'string' || 'length' in value) && value.length === 0)
    )
  }
  return (a: WorkItem, b: WorkItem) => {
    const x = cell(a, fieldId),
      y = cell(b, fieldId)
    if (empty(x) || empty(y)) return Number(empty(x)) - Number(empty(y))
    if (
      (fieldId === 'estimate' ||
        order.other?.get(fieldId)?.kind === 'number') &&
      typeof x === 'string' &&
      typeof y === 'string'
    ) {
      const difference = compareDecimals(x, y)
      return difference === 0n ? 0 : difference < 0n ? -sign : sign
    }
    if (ranks && Array.isArray(x) && Array.isArray(y)) {
      const [left, right] = [x, y]
      for (const choice of ranks) {
        const difference =
          Number(right.includes(choice.id)) - Number(left.includes(choice.id))
        if (difference !== 0) return sign * difference
      }
      return 0
    }
    if (
      typeof x === 'object' &&
      'day' in x &&
      typeof y === 'object' &&
      'day' in y
    )
      return sign * compareDates(x, y)
    return (
      sign *
      collator.compare(describe(a, fieldId, order), describe(b, fieldId, order))
    )
  }
}

function rowOrder(sort: readonly ViewSort[], order: Ordering) {
  const comparisons = sort.map((s) => comparator(s, order))
  function compare(a: WorkItem, b: WorkItem) {
    for (const compareField of comparisons) {
      const result = compareField(a, b)
      if (result !== 0) return result
    }
    return 0
  }
  return compare
}

function groupRows(
  items: readonly WorkItem[],
  fieldId: string,
  order: Ordering,
) {
  const sortGroup = comparator({ fieldId, direction: 'ascending' }, order)
  const groups = new Map<string, { first: WorkItem; members: WorkItem[] }>()
  for (const row of items) {
    const value = cell(row, fieldId)
    const identity =
      value === undefined || typeof value === 'string'
        ? value
        : 'year' in value
          ? formatCalendarDate(value)
          : value.toSorted()
    const key = JSON.stringify([fieldId, identity])
    const bucket = groups.get(key)
    if (bucket) bucket.members.push(row)
    else groups.set(key, { first: row, members: [row] })
  }
  const buckets = Array.from(groups).toSorted(([, a], [, b]) =>
    sortGroup(a.first, b.first),
  )
  return buckets
}

export function orderRows(
  items: readonly WorkItem[],
  { sort, group }: Pick<ViewQuery, 'sort' | 'group'>,
  order: Ordering,
): Result {
  const compare = rowOrder(sort, order)
  const rows: DisplayRow<WorkItem>[] = []
  function collect(items: readonly WorkItem[], path: readonly string[]) {
    const fieldId = group.at(path.length)
    if (fieldId === undefined) {
      for (const row of items.toSorted(compare))
        rows.push({
          kind: 'item',
          id: row.id,
          row,
          depth: 0,
          expanded: false,
          expandable: false,
        })
      return
    }
    const buckets = groupRows(items, fieldId, order)
    for (const [key, { first, members }] of buckets) {
      const next = [...path, key]
      rows.push({
        kind: 'group',
        id: JSON.stringify(next),
        depth: path.length,
        label: describe(first, fieldId, order),
        count: members.length,
        countLabel: order.countLabel(members.length),
        collapsed: false,
      })
      collect(members, next)
    }
  }
  collect(items, [])
  return { rows, itemCount: items.length }
}

export function requestRows(
  rows: readonly WorkItem[],
  query: ViewQuery,
  context: Context & Ordering,
  receive: (result: Result) => void,
) {
  return afterPause(() => {
    receive(orderRows(evaluate(rows, query, context), query, context))
  })
}

function changeGroup(
  row: WorkItem,
  field: string,
  id: string,
  first: WorkItem | undefined,
): WorkItem {
  if (field === 'status') return { ...row, status: [id] }
  if (field === 'priority') return { ...row, priority: first?.priority ?? [id] }
  if (!first) {
    if (['owner', 'labels', 'title', 'estimate', 'due'].includes(field))
      throw Error('BOARD_GROUP_MISSING')
    return { ...row, other: new Map(row.other).set(field, [id]) }
  }
  switch (field) {
    case 'owner':
      return { ...row, owner: first.owner }
    case 'labels':
      return { ...row, labels: first.labels }
    case 'title':
      return { ...row, title: first.title }
    case 'estimate':
      return { ...row, estimate: first.estimate }
    case 'due':
      return { ...row, due: first.due }
    default: {
      const value = cell(first, field)
      const other = new Map(row.other)
      if (value === undefined) other.delete(field)
      else other.set(field, value)
      return { ...row, other }
    }
  }
}

function placeCards(
  rows: WorkItem[],
  moved: WorkItem[],
  place: BoardMove['place'],
  target: readonly WorkItem[],
) {
  if (place.kind === 'between') {
    // A neighbor from an earlier move may have been refused.
    const before = target.find((row) => row.id === place.before)
    const after = target.find((row) => row.id === place.after)
    const anchor = before ?? after
    if (!anchor) return
    const index = rows.indexOf(anchor)
    return rows.toSpliced(before ? index : index + 1, 0, ...moved)
  }
  return place.kind === 'end' ? [...rows, ...moved] : [...moved, ...rows]
}

export function boardListKey({ columnId, laneId }: BoardList) {
  return JSON.stringify({ columnId, laneId })
}

function boardGroups(
  items: readonly WorkItem[],
  field: string,
  context: Ordering,
) {
  const groups = groupRows(items, field, context)
  const values = new Map<string, { title: string; members: WorkItem[] }>()
  // A column stays when it has no items.
  const other = context.other?.get(field)
  const several =
    field === 'labels' || (other?.kind === 'options' && other.multiple)
  const fixed = several ? undefined : ranking(field, context)
  for (const { id, label } of fixed ?? [])
    values.set(id, { title: label, members: [] })
  for (const [key, { first, members }] of groups) {
    const value = cell(first, field)
    const single = fixed !== undefined || field === 'owner'
    const id = single && Array.isArray(value) ? String(value[0] ?? key) : key
    values.set(id, { title: describe(first, field, context), members })
  }
  return values
}

export function boardResult(
  rows: readonly WorkItem[],
  query: ViewQuery,
  context: Context & Ordering,
) {
  const field = query.group[0] ?? 'status'
  const laneField = query.group[1]
  const items = evaluate(rows, query, context)
  const groups = boardGroups(items, field, context)
  const laneGroups =
    laneField === undefined ? undefined : boardGroups(items, laneField, context)
  const compare = rowOrder(query.sort, context)
  const data = new Map<string, { list: BoardList; members: WorkItem[] }>()
  const byRow = new Map<WorkItem, string>()
  const columns = Array.from(groups, ([id, { title, members }]) => {
    for (const row of members) byRow.set(row, id)
    return { id, title, blank: title === context.blank, count: members.length }
  })
  function add(members: WorkItem[], laneId?: string) {
    const counts = new Map<string, number>()
    for (const row of members.toSorted(compare)) {
      const columnId = byRow.get(row)
      if (columnId === undefined) throw Error('BOARD_COLUMN_MISSING')
      const list = laneId === undefined ? { columnId } : { columnId, laneId }
      const key = boardListKey(list)
      const entry = data.get(key)
      if (entry) entry.members.push(row)
      else data.set(key, { list, members: [row] })
      counts.set(columnId, (counts.get(columnId) ?? 0) + 1)
    }
    return counts
  }
  const lanes =
    laneGroups &&
    Array.from(laneGroups, ([id, { title, members }]) => ({
      id,
      title,
      blank: title === context.blank,
      count: members.length,
      counts: add(members, id),
    }))
  if (!laneGroups) for (const { members } of groups.values()) add(members)
  function read(list: BoardList, start: number, end: number) {
    return data.get(boardListKey(list))?.members.slice(start, end) ?? []
  }
  function forbidden(id: string) {
    return field === 'status' && id === 'blocked'
  }
  function unavailable(id: string) {
    return laneField === 'owner' && id === 'drew'
  }
  // The row with the values of a column and a lane.
  function place(row: WorkItem, { columnId, laneId }: Partial<BoardList>) {
    const first = (all: typeof groups | undefined, id: string) =>
      all?.get(id)?.members[0]
    const next =
      columnId === undefined
        ? row
        : changeGroup(row, field, columnId, first(groups, columnId))
    return laneId === undefined || laneField === undefined
      ? next
      : changeGroup(next, laneField, laneId, first(laneGroups, laneId))
  }
  function move({ cardIds, to, place: position }: BoardMove) {
    const { columnId, laneId } = to
    const column = groups.get(columnId)
    const lane = laneId === undefined ? undefined : laneGroups?.get(laneId)
    if (!column || (laneId !== undefined && !lane)) return 'changed'
    const target = data.get(boardListKey(to))?.members ?? []
    const source = new Map(rows.map((row) => [row.id, row]))
    const moved: WorkItem[] = []
    for (const id of cardIds) {
      const row = source.get(id)
      if (!row) return 'changed'
      if (forbidden(columnId) && row.status[0] !== columnId) return 'forbidden'
      if (
        field === 'status' &&
        columnId === 'review' &&
        id === '3' &&
        row.status[0] !== columnId
      )
        return 'reviewer'
      if (
        laneId !== undefined &&
        unavailable(laneId) &&
        row.owner[0] !== laneId
      )
        return 'unavailable'
      moved.push(place(row, to))
      source.delete(id)
    }
    return (
      placeCards([...source.values()], moved, position, target) ?? 'changed'
    )
  }
  return {
    field,
    laneField,
    columns,
    lanes,
    read,
    place,
    move,
    async targets(
      errors: { forbidden: string; unavailable: string },
      signal: SearchSignal,
    ) {
      const targets = await requestList(
        () =>
          columns.map(
            ({ id }) =>
              [
                id,
                forbidden(id) ? { reason: errors.forbidden } : 'allowed',
              ] as const,
          ),
        signal,
      )
      const columnsMap = new Map(targets)
      if (!lanes) return { columns: columnsMap }
      return {
        columns: columnsMap,
        lanes: new Map(
          lanes.map(
            ({ id }) =>
              [
                id,
                unavailable(id) ? { reason: errors.unavailable } : 'allowed',
              ] as const,
          ),
        ),
      }
    },
    locate(
      ids: ReadonlySet<string>,
      deliver: (list: BoardList, index: number, row: WorkItem) => void,
    ) {
      for (const { list, members } of data.values()) {
        for (const [index, row] of members.entries()) {
          if (ids.has(row.id)) deliver(list, index, row)
        }
      }
    },
    itemCount: items.length,
    cardIds: (
      list: BoardList,
      start: number,
      end: number,
      signal: SearchSignal,
    ) => {
      return requestList(
        () => read(list, start, end).map((row) => row.id),
        signal,
      )
    },
  }
}

export function locateCard(
  windows: ReadonlyMap<
    string,
    { list: BoardList; cards: ReadonlyMap<number, { readonly id: string }> }
  >,
  id: string,
) {
  for (const { list, cards } of windows.values()) {
    for (const [index, card] of cards) {
      if (card.id === id) return { ...list, index }
    }
  }
}

export function boardRequests(delayed: boolean) {
  const pending = new Map<string, () => void>()
  return {
    request(id: string, empty: boolean, deliver: () => void) {
      pending.get(id)?.()
      pending.delete(id)
      if (empty || !delayed) {
        deliver()
        return
      }
      pending.set(
        id,
        afterPause(() => {
          pending.delete(id)
          deliver()
        }),
      )
    },
    clear: () => {
      for (const cancel of pending.values()) cancel()
      pending.clear()
    },
  }
}

export function requestBoard(
  rows: readonly WorkItem[],
  query: ViewQuery,
  context: Context & Ordering,
  receive: (result: ReturnType<typeof boardResult>) => void,
) {
  return afterPause(() => {
    receive(boardResult(rows, query, context))
  })
}
