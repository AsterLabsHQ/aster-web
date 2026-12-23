import { expect, it } from 'vitest'
import { linkHit } from '../../packages/timeline/src/link-layout'
import { indexDependencies } from '../../packages/timeline/src/routing'
import { proposalDates } from '../../packages/timeline/src/schedule'
import type {
  TimelineBar,
  TimelineItemRow,
} from '../../packages/timeline/src/types'

const date = (day: number) => ({ year: 2026, month: 6, day })
const bar: TimelineBar = {
  id: 'a',
  title: 'Export the table',
  type: 'task',
  typeHue: 'blue',
  typeLabel: 'Task',
  start: date(4),
  end: date(6),
  accessibleName: 'Export the table, Jun 4 to Jun 6',
  accessibleDescription: 'Task',
  detail: {
    typeFieldLabel: 'Type',
    nodeFieldLabel: 'Status',
    ownerLabel: 'Owner',
    owner: { name: 'Unassigned' },
    estimateLabel: 'Estimate',
    estimate: 'None',
    scheduleLabel: 'Schedule',
    schedule: 'Jun 4 to Jun 6',
    predecessorsLabel: 'Predecessors',
    predecessors: [],
    successorsLabel: 'Successors',
    successors: [],
    noLinksText: 'None',
    closeLabel: 'Close',
  },
}
const dated: TimelineItemRow = { kind: 'item', id: 'a', label: 'A', bar }
const undated: TimelineItemRow = { kind: 'item', id: 'a', label: 'A' }

it('finds no bar for a link in a row without dates', () => {
  const layout = {
    items: [{ index: 0, start: 0, end: 40, size: 40, key: 0, lane: 0 }],
    rangeStart: date(1),
    rangeEnd: date(30),
    scale: 'day',
    barHeight: 28,
    diamondSize: 12,
    canvasWidth: 1200,
    handleOffset: 8,
  } as const
  let found = 0
  for (let x = 0; x < layout.canvasWidth; x += 10) {
    if (linkHit(layout, () => dated, x, 20)) found++
    expect(linkHit(layout, () => undated, x, 20)).toBeUndefined()
  }
  expect(found).toBeGreaterThan(0)
})

it('rejects a dependency and a proposal for a loaded row without a bar', () => {
  const from = { row: 0, barId: 'a', start: date(4), end: date(6) }
  const to = { barId: 'b', start: date(8), end: date(9) }
  const line = {
    id: 'line',
    kind: 'finish-to-start',
    critical: false,
    violated: false,
    from,
    to,
  } as const
  expect(() => indexDependencies([line], 1, () => dated)).not.toThrow()
  expect(() => indexDependencies([line], 1, () => undated)).toThrow(
    'TIMELINE_DEPENDENCY_DATES',
  )
  // Without a row number nothing is compared.
  expect(
    indexDependencies(
      [{ ...line, from: { ...from, row: undefined } }],
      1,
      () => undated,
    ).byBar.has('a'),
  ).toBe(true)

  const change = {
    barId: 'a',
    part: 'bar',
    start: date(5),
    end: date(7),
  } as const
  const proposal = {
    change,
    status: 'review',
    statusText: 'Changed',
    bars: [
      { ...change, row: 0, title: 'A', fromText: 'Jun 4', toText: 'Jun 5' },
    ],
  } as const
  expect(proposalDates(proposal, 1, () => dated).size).toBe(1)
  expect(() => proposalDates(proposal, 1, () => undated)).toThrow(
    'TIMELINE_PROPOSAL_BAR',
  )
})
