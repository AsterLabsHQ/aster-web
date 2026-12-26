import { expect, it } from 'vitest'
import {
  formatCalendarDate,
  parseCalendarDate,
} from '../../packages/ui/src/calendar'
import type {
  WorkloadItem,
  WorkloadPage,
} from '../../domains/work-items/src/people/api'
import {
  barsOf,
  calendarOf,
  lanesOf,
  projectHues,
} from '../../domains/work-items/src/people/lanes'

function item(
  recordId: string,
  segments: WorkloadItem['segments'],
  more: Partial<WorkloadItem> = {},
): WorkloadItem {
  return {
    memberId: 'maya',
    projectId: 'apollo',
    projectName: 'Apollo',
    recordId,
    recordTitle: 'Title of ' + recordId,
    kind: 'work_item',
    name: 'Title of ' + recordId,
    segments,
    ...more,
  }
}
function page(items: WorkloadItem[], ...people: string[]): WorkloadPage {
  return {
    days: [],
    members: people.map((memberId) => ({
      memberId,
      name: memberId.toUpperCase(),
      scheduledCount: 1,
      incompleteCount: 0,
      unscheduledCount: 0,
    })),
    items,
  }
}
const planned = [{ startDate: '2026-12-01', dueDate: '2026-12-03' }]

it('draws one bar for each stretch of work', () => {
  const bars = barsOf(
    item(
      'one',
      [
        {
          startDate: '2026-12-01',
          dueDate: '2026-12-03',
          estimatedMinutes: 60,
        },
        // One date alone is one day.
        { dueDate: '2026-12-08' },
        { estimatedMinutes: 30 },
        // The server does not promise the order.
        { startDate: '2026-12-09', dueDate: '2026-12-08' },
      ],
      { estimatedMinutes: 90, kind: 'node', nodeId: 'design' },
    ),
  )
  expect(
    bars.map(({ id, start, end, minutes }) => [
      id,
      formatCalendarDate(start),
      formatCalendarDate(end),
      minutes,
    ]),
  ).toEqual([
    ['maya/apollo/one/design/0', '2026-12-01', '2026-12-03', 60],
    ['maya/apollo/one/design/1', '2026-12-08', '2026-12-08', 90],
  ])
})

it('puts the work of a person into one lane, over several pages', () => {
  const lanes = lanesOf(
    [
      page([item('one', planned), item('two', [])], 'maya'),
      page(
        [item('three', planned), item('four', planned, { memberId: 'liam' })],
        'maya',
        'liam',
      ),
    ],
    [
      { id: 'liam', name: 'Liam', kind: 'agent' },
      { id: 'noor', name: 'Noor', kind: 'human' },
    ],
    true,
  )
  expect(
    lanes.map(({ id, name, bars, waiting }) => [
      id,
      name,
      bars.map((bar) => bar.item.recordId),
      waiting.map(({ recordId }) => recordId),
    ]),
  ).toEqual([
    ['maya', 'MAYA', ['one', 'three'], ['two']],
    ['liam', 'LIAM', ['four'], []],
    ['noor', 'Noor', [], []],
  ])
  expect(lanes[2]?.summary).toBeUndefined()
  expect(lanes.map(({ agent }) => agent)).toEqual([false, true, false])
})

it('keeps agent identities when a filter excludes people without work', () => {
  const lanes = lanesOf(
    [page([item('one', planned)], 'maya')],
    [
      { id: 'maya', name: 'Maya', kind: 'agent' },
      { id: 'noor', name: 'Noor', kind: 'human' },
    ],
    false,
  )
  expect(lanes.map(({ id, agent }) => [id, agent])).toEqual([['maya', true]])
})

it('gives each project a color of its own while there are enough', () => {
  const projects = 'abcdef'.split('').map((projectId) => ({ projectId }))
  const hues = projectHues(projects)
  expect(new Set(hues.values()).size).toBe(6)
  // The order in which they come does not matter.
  expect(projectHues(projects.toReversed())).toEqual(hues)
  expect(projectHues([...projects, { projectId: 'g' }]).get('g')).toBeDefined()
})

it('takes the working days of the server', () => {
  const { isNonWorking } = calendarOf([
    { date: '2026-12-25', working: false, availableMinutes: 0 },
    { date: '2026-12-26', working: true, availableMinutes: 480 },
  ])
  const days = ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']
  expect(days.map((day) => isNonWorking(parseCalendarDate(day)))).toEqual([
    false,
    true,
    false,
    true,
  ])
})

it('compares the work of each day with the time of a person', () => {
  const days = ['2026-12-03', '2026-12-04', '2026-12-05'].map(
    (date, index) => ({
      date,
      working: index < 2,
      availableMinutes: index < 2 ? 480 : 0,
    }),
  )
  const person = {
    memberId: 'maya',
    name: 'Maya',
    scheduledCount: 1,
    incompleteCount: 0,
    unscheduledCount: 0,
  }
  const dailyMinutes = [480, 500, 30]
  const [maya, liam, noor] = lanesOf(
    [
      {
        days,
        members: [
          { ...person, dailyMinutes },
          {
            ...person,
            memberId: 'liam',
            dailyMinutes,
            availableMinutes: [240, 600, 600],
          },
          { ...person, memberId: 'noor' },
        ],
        items: [],
      },
    ],
    [],
    false,
  )
  expect(maya?.load).toEqual({
    start: { year: 2026, month: 12, day: 3 },
    planned: dailyMinutes,
    available: [480, 480, 0],
  })
  expect(liam?.load?.available).toEqual([240, 600, 600])
  expect(noor?.load).toBeUndefined()
})
