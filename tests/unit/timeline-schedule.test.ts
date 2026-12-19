import { describe, expect, it } from 'vitest'
import { isWeekend, type WorkCalendar } from '../../packages/ui/src/calendar'
import {
  scaleDayWidth,
  timelineScales,
} from '../../packages/timeline/src/scale'
import {
  displayedDates,
  draftSchedule,
  needsReview,
  proposalDates,
  scheduleDrag,
  schedulePicker,
  scheduleZones,
} from '../../packages/timeline/src/schedule'
import type {
  TimelineBar,
  TimelineProposal,
  TimelineScheduleChange,
} from '../../packages/timeline/src/types'

const date = (day: number) => ({ year: 2026, month: 6, day })
const dates = (start: number, end: number) => ({
  start: date(start),
  end: date(end),
})
const calendar = { isNonWorking: isWeekend }
const bar: TimelineBar = {
  id: 'a',
  title: 'A',
  ...dates(4, 8),
  type: 'task',
  typeHue: 'blue',
  typeLabel: 'Task',
  editable: true,
  accessibleName: 'A',
  accessibleDescription: 'Scheduled',
  detail: {
    typeFieldLabel: 'Type',
    ownerLabel: 'Owner',
    owner: { memberId: 'a', name: 'A' },
    estimateLabel: 'Estimate',
    estimate: '3',
    scheduleLabel: 'Dates',
    schedule: 'June',
    predecessorsLabel: 'Before',
    predecessors: [],
    successorsLabel: 'After',
    successors: [],
    noLinksText: 'None',
    closeLabel: 'Close',
  },
}
const change: TimelineScheduleChange = {
  barId: 'a',
  part: 'bar',
  ...dates(8, 10),
}
const proposed = {
  ...change,
  row: 0,
  title: 'A',
  fromText: 'June 4',
  toText: 'June 8',
}
const proposal: TimelineProposal = {
  change,
  status: 'review',
  statusText: 'Changed',
  bars: [proposed],
}

describe('schedule drafts', () => {
  it.each([
    ['bar', 2, 8, 10],
    ['bar', -1, 3, 5],
    ['bar', -20, 1, 3],
    ['bar', 20, 10, 12],
    ['start', 2, 8, 8],
    ['start', -2, 2, 8],
    ['start', 20, 8, 8],
    ['start', -20, 1, 8],
    ['end', -1, 4, 5],
    ['end', 1, 4, 9],
    ['end', -20, 4, 4],
    ['end', 20, 4, 12],
  ] as const)('moves %s by %i days', (part, days, start, end) => {
    expect(draftSchedule(bar, part, days, calendar, date(1), date(14))).toEqual(
      { barId: bar.id, part, ...dates(start, end) },
    )
  })
  it('counts holidays and working Saturdays in both the source and the destination', () => {
    const adjusted: WorkCalendar = {
      isNonWorking: (d) => d.day === 9 || (d.day !== 6 && isWeekend(d)),
    }
    expect(
      draftSchedule(bar, 'bar', 2, adjusted, date(1), date(20)),
    ).toMatchObject(dates(6, 11))
    expect(
      draftSchedule(bar, 'bar', 5, adjusted, date(1), date(20)),
    ).toMatchObject(dates(10, 15))
    expect(
      draftSchedule(bar, 'end', 1, adjusted, date(1), date(20)),
    ).toMatchObject(dates(4, 10))
  })
  it('snaps milestones in both directions and never separates their dates', () => {
    const milestone = { ...bar, ...dates(5, 5), milestone: true }
    expect(
      draftSchedule(milestone, 'bar', 1, calendar, date(1), date(14)),
    ).toMatchObject(dates(8, 8))
    expect(
      draftSchedule(
        { ...milestone, ...dates(8, 8) },
        'bar',
        -1,
        calendar,
        date(1),
        date(14),
      ),
    ).toMatchObject(dates(5, 5))
    expect(scheduleZones(milestone, 30, calendar, date(1), date(14))).toEqual({
      start: false,
      end: false,
    })
  })
  it('keeps calendar duration when no day is worked and forbids resizing', () => {
    const off = { ...bar, ...dates(6, 7) }
    expect(
      draftSchedule(off, 'bar', 1, calendar, date(1), date(14)),
    ).toMatchObject(dates(7, 8))
    expect(
      draftSchedule(off, 'bar', -8, calendar, date(1), date(14)),
    ).toMatchObject(dates(1, 2))
    expect(
      draftSchedule(off, 'end', 2, calendar, date(1), date(14)),
    ).toMatchObject(dates(6, 7))
    expect(scheduleZones(off, 30, calendar, date(1), date(14))).toEqual({
      start: false,
      end: false,
    })
  })
  it('hides zones on narrow bars and clipped ends', () => {
    expect(scheduleZones(bar, 27, calendar, date(1), date(14))).toEqual({
      start: false,
      end: false,
    })
    expect(scheduleZones(bar, 28, calendar, date(4), date(8))).toEqual({
      start: true,
      end: true,
    })
    expect(scheduleZones(bar, 28, calendar, date(5), date(8))).toEqual({
      start: false,
      end: true,
    })
    expect(scheduleZones(bar, 28, calendar, date(4), date(7))).toEqual({
      start: true,
      end: false,
    })
  })
})

describe('pointer schedule', () => {
  const press = {
    type: 'press',
    pointerId: 1,
    x: 70,
    y: 10,
    offset: 50,
    bar,
    part: 'bar',
    row: 0,
    resultKey: 'r',
  } as const
  const down = scheduleDrag(null, press).state
  const move = {
    type: 'move',
    pointerId: 1,
    x: 74,
    y: 10,
    offset: 50,
    scale: 'day',
    calendar,
    rangeStart: date(1),
    rangeEnd: date(20),
  } as const
  it('leaves short presses as clicks and ignores other pointers', () => {
    expect(scheduleDrag(down, { ...move, x: 73 }).state).toBe(down)
    expect(scheduleDrag(down, { ...move, type: 'drop', x: 73 })).toEqual({
      state: null,
      change: undefined,
    })
    expect(
      scheduleDrag(down, { ...move, pointerId: 2, type: 'drop' }).state,
    ).toBe(down)
    expect(scheduleDrag(down, { ...press, pointerId: 2 }).state).toBe(down)
  })
  it('starts at four pixels, elides an unchanged drop and forgets a canceled pointer', () => {
    const drag = scheduleDrag(down, move)
    expect(drag.state?.draft).toMatchObject(dates(4, 8))
    expect(scheduleDrag(drag.state, { ...move, type: 'drop' })).toEqual({
      state: null,
      change: undefined,
    })
    const canceled = scheduleDrag(drag.state, { type: 'cancel' })
    expect(canceled).toEqual({ state: null, change: undefined })
    expect(
      scheduleDrag(canceled.state, { ...move, type: 'drop', x: 150 }),
    ).toEqual(canceled)
  })
  it.each(timelineScales)('includes horizontal scroll at %s scale', (scale) => {
    const width = scaleDayWidth(scale)
    const pointer = {
      ...move,
      scale,
      x: press.x + width,
      y: 15,
      offset: press.offset + width,
    }
    const drag = scheduleDrag(down, pointer)
    expect(drag.change).toBeUndefined()
    expect(drag.state?.draft).toEqual(change)
    expect(scheduleDrag(drag.state, pointer).state).toBe(drag.state)
    expect(scheduleDrag(drag.state, { ...pointer, type: 'drop' })).toEqual({
      state: null,
      change,
    })
  })
  it('rounds half a day away from the press in either direction', () => {
    expect(scheduleDrag(down, { ...move, x: 50 }).state?.draft).toMatchObject(
      dates(3, 5),
    )
    expect(scheduleDrag(down, { ...move, x: 90 }).state?.draft).toMatchObject(
      dates(5, 9),
    )
  })
})

describe('schedule proposals', () => {
  it('only skips confirmation for the exact single change', () => {
    expect(needsReview(change, proposal)).toBe(false)
    for (const bars of [
      [],
      [{ ...proposed, barId: 'b' }],
      [{ ...proposed, start: date(7) }],
      [{ ...proposed, end: date(11) }],
      [proposed, { ...proposed, barId: 'b' }],
    ]) {
      expect(needsReview(change, { ...proposal, bars })).toBe(true)
    }
  })
  it('checks row bounds, loaded identities and duplicates even outside the result', () => {
    const loaded = () => ({ kind: 'item' as const, id: 'a', label: 'A', bar })
    for (const row of [-1, 0.5, 1]) {
      expect(() =>
        proposalDates({ ...proposal, bars: [{ ...proposed, row }] }, 1, loaded),
      ).toThrow('TIMELINE_PROPOSAL_ROW')
    }
    expect(() =>
      proposalDates(
        { ...proposal, bars: [{ ...proposed, barId: 'b' }] },
        1,
        loaded,
      ),
    ).toThrow('TIMELINE_PROPOSAL_BAR')
    expect(() =>
      proposalDates(
        { ...proposal, bars: [proposed, { ...proposed, row: undefined }] },
        1,
        loaded,
      ),
    ).toThrow('TIMELINE_PROPOSAL_BAR')
    expect(proposalDates(proposal, 1, loaded).get('a')).toBe(proposed)
    expect(proposalDates(proposal, 1, () => undefined).get('a')).toBe(proposed)
  })
  it('uses the request while checking, follows the server and restores the row on failure', () => {
    const draft = { ...change, ...dates(10, 12) }
    const loading = proposalDates(
      { ...proposal, status: 'loading', bars: [] },
      1,
      () => undefined,
    )
    const review = proposalDates(proposal, 1, () => undefined)
    const failed = proposalDates(
      { ...proposal, status: 'failed' },
      1,
      () => undefined,
    )
    expect(displayedDates('a', bar, loading, undefined)).toBe(change)
    expect(displayedDates('a', bar, review, undefined)).toBe(proposed)
    expect(displayedDates('a', bar, review, draft)).toBe(draft)
    expect(displayedDates('b', bar, review, draft)).toBe(bar)
    expect(displayedDates('a', bar, failed, undefined)).toBe(bar)
  })
})

it('uses the date cell checks and only reports changed dates', () => {
  const labels = { invalidDateText: 'date', invalidOrderText: 'order' }
  expect(
    schedulePicker(bar, '2026-06-04', '2026-06-08', labels).change,
  ).toBeUndefined()
  expect(schedulePicker(bar, '2026-06-31', '2026-06-08', labels).error).toBe(
    'date',
  )
  expect(schedulePicker(bar, '2026-06-09', '2026-06-08', labels).error).toBe(
    'order',
  )
  expect(
    schedulePicker(bar, '2026-06-05', '2026-06-08', labels).change?.part,
  ).toBe('start')
  expect(
    schedulePicker(bar, '2026-06-04', '2026-06-09', labels).change?.part,
  ).toBe('end')
  expect(
    schedulePicker(
      { ...bar, milestone: true, ...dates(4, 4) },
      '2026-06-08',
      '',
      labels,
    ).change,
  ).toEqual({ ...change, ...dates(8, 8) })
})
