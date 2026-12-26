import type { TimelineBar } from '@aster/timeline'
import {
  compareDates,
  formatCalendarDate,
  isWeekend,
  parseCalendarDate,
  type CalendarDate,
  type WorkCalendar,
} from '@aster/ui'
import type {
  SpaceMember,
  WorkloadItem,
  WorkloadPage,
  WorkloadSummary,
} from './api'

export type LaneBar = {
  readonly id: string
  readonly item: WorkloadItem
  readonly start: CalendarDate
  readonly end: CalendarDate
  readonly minutes: number | undefined
}
// One person with their work.
export type Lane = {
  readonly id: string
  readonly name: string
  readonly agent: boolean
  readonly summary: WorkloadSummary | undefined
  readonly bars: readonly LaneBar[]
  // Work without any date.
  readonly waiting: readonly WorkloadItem[]
}

export function workId({
  memberId,
  projectId,
  recordId,
  nodeId,
}: WorkloadItem) {
  return [memberId, projectId, recordId, nodeId ?? ''].join('/')
}

function day(iso: string | undefined) {
  return iso === undefined ? undefined : parseCalendarDate(iso)
}

// One date alone makes a bar of one day.
export function barsOf(item: WorkloadItem): readonly LaneBar[] {
  return item.segments.flatMap(
    ({ startDate, dueDate, estimatedMinutes }, index) => {
      const start = day(startDate ?? dueDate)
      const end = day(dueDate ?? startDate)
      return start && end && compareDates(start, end) <= 0
        ? [
            {
              id: [workId(item), index].join('/'),
              item,
              start,
              end,
              minutes: estimatedMinutes ?? item.estimatedMinutes,
            },
          ]
        : []
    },
  )
}

// The people in the order of the server. Then the ones without work, once every page is
// here and nothing else hides somebody.
export function lanesOf(
  pages: readonly WorkloadPage[],
  roster: readonly SpaceMember[],
  includeIdle: boolean,
): readonly Lane[] {
  const kinds = new Map(roster.map(({ id, kind }) => [id, kind]))
  const work = new Map<string, WorkloadItem[]>()
  const people = new Map<string, WorkloadSummary>()
  for (const { members, items } of pages) {
    for (const member of members) people.set(member.memberId, member)
    for (const item of items) {
      const known = work.get(item.memberId)
      if (known) known.push(item)
      else work.set(item.memberId, [item])
    }
  }
  return [
    ...[...people.values()].map((summary): Lane => {
      const items = work.get(summary.memberId) ?? []
      const bars = items.map((item) => ({ item, bars: barsOf(item) }))
      return {
        id: summary.memberId,
        name: summary.name,
        agent: kinds.get(summary.memberId) === 'agent',
        summary,
        bars: bars.flatMap((one) => one.bars),
        waiting: bars
          .filter((one) => one.bars.length === 0)
          .map(({ item }) => item),
      }
    }),
    ...(includeIdle ? roster : [])
      .filter(({ id }) => !people.has(id))
      .map(({ id, name, kind }): Lane => ({
        id,
        name,
        agent: kind === 'agent',
        summary: undefined,
        bars: [],
        waiting: [],
      })),
  ]
}

type Hue = TimelineBar['typeHue']
const hues = [
  'blue',
  'green',
  'orange',
  'purple',
  'teal',
  'yellow',
] as const satisfies readonly Hue[]
function placeOf(id: string) {
  let hash = 0
  for (const letter of id)
    hash = (hash * 31 + (letter.codePointAt(0) ?? 0)) % 1_000_003
  return hash % hues.length
}
// Each project keeps its color as long as the others leave it free.
export function projectHues(
  items: readonly Pick<WorkloadItem, 'projectId'>[],
): ReadonlyMap<string, Hue> {
  const found = new Map<string, Hue>()
  const ids = [...new Set(items.map(({ projectId }) => projectId))].toSorted()
  for (const id of ids) {
    const from = placeOf(id)
    const order = [...hues.slice(from), ...hues.slice(0, from)]
    const taken = new Set(found.values())
    found.set(id, order.find((hue) => !taken.has(hue)) ?? order[0] ?? 'gray')
  }
  return found
}

// The working days as the server counts them. It says nothing about other days.
export function calendarOf(days: WorkloadPage['days'] = []): WorkCalendar {
  const known = new Map(days.map(({ date, working }) => [date, working]))
  return {
    isNonWorking: (date) => {
      const working = known.get(formatCalendarDate(date))
      return working === undefined ? isWeekend(date) : !working
    },
  }
}
