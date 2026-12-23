import { describe, expect, it } from 'vitest'
import { isWeekend, type WorkCalendar } from '../../packages/ui/src/calendar'
import {
  scaleDayWidth,
  timelineScales,
} from '../../packages/timeline/src/scale'
import {
  displayedDates,
  draftSchedule,
  proposalDates,
  scheduleDrag,
  schedulePicker,
  scheduleZones,
} from '../../packages/timeline/src/schedule'
import {
  assertLinkKinds,
  linkDrag,
  linkKindChange,
  needsReview,
} from '../../packages/timeline/src/linking'
import type {
  TimelineBar,
  TimelineLinkChange,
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
    dayWidth: 40,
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
      dayWidth: width,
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

describe('first dates', () => {
  // The press was 10 pixels into June 4 (a Thursday).
  const press = {
    type: 'press',
    bar: { id: 'row', ...dates(4, 4) },
    grab: 10,
    part: 'bar',
    pointerId: 1,
    x: 100,
    y: 10,
    offset: 0,
    row: 0,
    resultKey: 'r',
  } as const
  const down = scheduleDrag(null, press).state
  const move = {
    type: 'move',
    pointerId: 1,
    x: 104,
    y: 10,
    offset: 0,
    dayWidth: 40,
    calendar,
    rangeStart: date(1),
    rangeEnd: date(20),
  } as const
  const drawn = (x: number, more = {}) =>
    scheduleDrag(down, { ...move, x, ...more }).state?.draft

  it('is a press until the pointer moves four pixels to a side', () => {
    expect(scheduleDrag(down, { ...move, x: 103, y: 60 }).state).toBe(down)
    expect(scheduleDrag(down, { ...move, type: 'drop', x: 103 })).toEqual({
      state: null,
      change: undefined,
    })
    expect(drawn(104)).toEqual({ barId: 'row', part: 'bar', ...dates(4, 4) })
  })
  it('reaches from the pressed day to the day below the pointer', () => {
    expect(drawn(129)).toMatchObject(dates(4, 4))
    expect(drawn(130)).toMatchObject(dates(4, 5))
    expect(drawn(91)).toMatchObject(dates(4, 4))
    expect(drawn(89)).toMatchObject(dates(3, 4))
    // Through a scroll of the chart as well.
    expect(drawn(104, { offset: 196 })).toMatchObject(dates(4, 9))
  })
  it('ends on working days, unless there are none', () => {
    // June 6 and 7 are a weekend.
    expect(drawn(210)).toMatchObject(dates(4, 5))
    expect(drawn(250)).toMatchObject(dates(4, 8))
    const weekend = scheduleDrag(null, {
      ...press,
      bar: { id: 'row', ...dates(6, 6) },
    }).state
    expect(
      scheduleDrag(weekend, { ...move, x: 130 }).state?.draft,
    ).toMatchObject(dates(6, 7))
    expect(
      scheduleDrag(weekend, { ...move, x: 209 }).state?.draft,
    ).toMatchObject(dates(8, 8))
  })
  it('stays in the range of the chart and always is a change', () => {
    expect(drawn(-900)).toMatchObject(dates(1, 4))
    expect(drawn(5000)).toMatchObject(dates(4, 19))
    expect(scheduleDrag(down, { ...move, type: 'drop' })).toEqual({
      state: null,
      change: { barId: 'row', part: 'bar', ...dates(4, 4) },
    })
  })
  it('takes any dates from the picker', () => {
    const labels = { invalidDateText: 'date', invalidOrderText: 'order' }
    const pick = (start: string, end: string) =>
      schedulePicker({ id: 'row' }, start, end, labels)
    expect(pick('2026-06-04', '2026-06-04').change).toEqual({
      barId: 'row',
      part: 'bar',
      ...dates(4, 4),
    })
    expect(pick('2026-06-04', '').error).toBe('date')
    expect(pick('2026-06-05', '2026-06-04').error).toBe('order')
  })
})

describe('dependency editing', () => {
  const start = { kind: 'finish-to-start', label: 'Start' } as const
  const finish = { kind: 'finish-to-finish', label: 'Finish' } as const
  const source = { row: 0, bar }
  const hit = { row: 1, bar: { ...bar, id: 'b' }, x: 60, width: 20 }
  const pointer = {
    pointerId: 7,
    resultKey: 'plan',
    x: 50,
    y: 20,
    kinds: [start, finish],
  }
  const press = { ...pointer, type: 'press', source } as const
  const move = {
    ...pointer,
    type: 'move',
    x: 69,
    y: 60,
    hit,
    adjacent: undefined,
  } as const
  const drop = { ...move, type: 'drop' } as const
  const drag = linkDrag(null, press).state

  it('only changes a different kind, even when the old kind is unavailable', () => {
    expect(linkKindChange('line', start.kind, start.kind)).toBeUndefined()
    for (const current of [finish.kind, 'start-to-finish']) {
      expect(linkKindChange('line', current, start.kind)).toEqual({
        type: 'change',
        dependencyId: 'line',
        kind: start.kind,
      })
    }
  })

  it('requires the start side, permits either default and rejects duplicate or unsupported kinds', () => {
    expect(assertLinkKinds([start])).toBe(start.kind)
    expect(assertLinkKinds([finish, start])).toBe(finish.kind)
    for (const kinds of [
      [],
      [finish],
      [start, start],
      [start, { kind: 'start-to-finish', label: 'Other' } as const],
    ])
      expect(() => assertLinkKinds(kinds)).toThrow('TIMELINE_LINK_KINDS')
  })

  it('tracks the pointer and snaps only to the available sides', () => {
    expect(drag).toMatchObject({
      source,
      target: undefined,
      blocked: false,
      kind: start.kind,
    })
    const snapped = linkDrag(drag, move)
    expect(snapped.change).toBeUndefined()
    expect(snapped.state).toMatchObject({
      x: 69,
      y: 60,
      target: hit,
      kind: start.kind,
    })
    expect(linkDrag(snapped.state, { ...move, x: 70 }).state?.kind).toBe(
      finish.kind,
    )
    expect(
      linkDrag(drag, { ...drop, x: 75, kinds: [start] }).change?.kind,
    ).toBe(start.kind)
    expect(
      linkDrag(drag, {
        ...drop,
        x: 75,
        hit: { ...hit, bar: { ...hit.bar, milestone: true } },
      }).change?.kind,
    ).toBe(start.kind)
    expect(
      linkDrag(snapped.state, { ...move, hit: undefined }).state,
    ).toMatchObject({ target: undefined, blocked: false })
    expect(linkDrag(snapped.state, { ...drop, x: 75 })).toEqual({
      state: null,
      change: { type: 'add', from: 'a', to: 'b', kind: finish.kind },
    })
  })

  it('blocks self links, read-only bars and existing links in either direction', () => {
    const from = { barId: bar.id }
    const to = { barId: hit.bar.id }
    const line = {
      id: 'line',
      from,
      to,
      kind: start.kind,
      violated: false,
      critical: false,
    }
    const readOnly = { ...bar, editable: false }
    expect(
      linkDrag(null, { ...press, source: { ...source, bar: readOnly } }).state,
    ).toBeNull()
    for (const event of [
      { ...move, hit: { ...hit, bar } },
      { ...move, hit: { ...hit, bar: { ...hit.bar, editable: false } } },
      { ...move, adjacent: [line] },
      { ...move, adjacent: [{ ...line, from: to, to: from }] },
    ]) {
      expect(linkDrag(drag, event).state).toMatchObject({
        target: undefined,
        blocked: true,
      })
      expect(linkDrag(drag, { ...event, type: 'drop' })).toEqual({
        state: null,
        change: undefined,
      })
    }
  })

  it('blocks a dependency listed in the card even when the drawing layer is hidden', () => {
    const link = {
      dependencyId: 'line',
      kind: start.kind,
      title: 'B',
      relationText: 'Before',
      target: { row: 1, barId: 'b' },
    }
    const linked = {
      ...bar,
      detail: {
        ...bar.detail,
        links: {
          predecessorsLabel: 'Before',
          predecessors: [],
          successorsLabel: 'After',
          successors: [link],
          emptyText: 'None',
        },
      },
    }
    const state = linkDrag(null, {
      ...press,
      source: { ...source, bar: linked },
    }).state
    expect(linkDrag(state, drop).change).toBeUndefined()
  })

  it('ignores other pointers and cancels on a result change, cancellation or a missed drop', () => {
    const state = linkDrag(drag, move).state
    expect(linkDrag(state, { ...drop, pointerId: 8 }).state).toBe(state)
    expect(linkDrag(state, { ...press, pointerId: 8 }).state).toBe(state)
    const idle = { state: null, change: undefined }
    expect(linkDrag(state, { ...drop, resultKey: 'new' })).toEqual(idle)
    expect(linkDrag(state, { ...drop, hit: undefined })).toEqual(idle)
    expect(linkDrag(state, { type: 'cancel' })).toEqual(idle)
    expect(linkDrag(null, drop)).toEqual(idle)
  })

  it('only asks about a dependency when dates move, and never borrows a date from the request', () => {
    const changes: TimelineLinkChange[] = [
      { type: 'add', from: 'a', to: 'b', kind: start.kind },
      { type: 'change', dependencyId: 'line', kind: finish.kind },
      { type: 'remove', dependencyId: 'line' },
    ]
    for (const request of changes) {
      const plan = { ...proposal, change: request }
      expect(needsReview(request, plan)).toBe(true)
      expect(needsReview(request, { ...plan, bars: [] })).toBe(false)
      expect(
        proposalDates(
          { ...plan, status: 'loading', bars: [] },
          1,
          () => undefined,
        ).size,
      ).toBe(0)
      expect(proposalDates(plan, 1, () => undefined).get('a')).toBe(proposed)
    }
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
