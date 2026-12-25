import type { CalendarDate } from '../../packages/ui/src/calendar'
import { describe, expect, it } from 'vitest'
import { draftOf } from '../../packages/calendar/src/dragging'
import type { CalendarItem } from '../../packages/calendar/src/types'
import { draftBar, packWeek, weeksOf } from '../../packages/calendar/src/weeks'

const on = (month: number, day: number, year = 2026): CalendarDate => ({
  year,
  month,
  day,
})
const item = (id: string, start: CalendarDate, end = start): CalendarItem => ({
  id,
  title: id,
  type: 'task',
  start,
  end,
  editable: true,
})
const [week = []] = weeksOf(on(6, 10), 'week', 1)

describe('the weeks', () => {
  it('holds the whole month and no week more', () => {
    const june = weeksOf(on(6, 17), 'month', 1)
    expect(june).toHaveLength(5)
    expect(june[0]?.[0]).toEqual(on(6, 1))
    expect(june[4]?.[6]).toEqual(on(7, 5))
    expect(weeksOf(on(8, 31), 'month', 1)).toHaveLength(6)
    expect(weeksOf(on(2, 1), 'month', 0)).toHaveLength(4)
  })
  it('begins on the first day of the week', () => {
    expect(weeksOf(on(6, 14), 'week', 1)[0]?.[0]).toEqual(on(6, 8))
    expect(weeksOf(on(6, 14), 'week', 0)[0]?.[0]).toEqual(on(6, 14))
  })
})

describe('the lines of a week', () => {
  it('puts earlier and longer items first and fills the gaps', () => {
    const { bars } = packWeek(
      [
        item('short', on(6, 8)),
        item('long', on(6, 8), on(6, 11)),
        item('later', on(6, 9), on(6, 10)),
      ],
      week,
      4,
    )
    expect(
      bars.map(({ item, line, column, span }) => [item.id, line, column, span]),
    ).toEqual([
      ['long', 0, 0, 4],
      ['short', 1, 0, 1],
      ['later', 1, 1, 2],
    ])
  })
  it('cuts an item at both ends of the week', () => {
    const { bars } = packWeek([item('all', on(6, 1), on(6, 30))], week, 3)
    expect(bars[0]).toMatchObject({
      column: 0,
      span: 7,
      fromBefore: true,
      goesOn: true,
    })
  })
  it('leaves out what lies in another week and dates in the wrong order', () => {
    expect(
      packWeek(
        [
          item('before', on(6, 7)),
          item('after', on(6, 15)),
          item('wrong', on(6, 12), on(6, 9)),
        ],
        week,
        3,
      ).bars,
    ).toEqual([])
  })
  it('counts what a crowded day hides, and nothing on the other days', () => {
    const items = ['a', 'b', 'c', 'd'].map((id) => item(id, on(6, 8)))
    const { bars, hidden } = packWeek(
      [...items, item('alone', on(6, 12))],
      week,
      3,
    )
    expect(bars.map(({ item }) => item.id)).toEqual(['a', 'b', 'alone'])
    expect(hidden).toEqual([2, 0, 0, 0, 0, 0, 0])
  })
  it('uses the last line for a bar when all of them fit', () => {
    const items = ['a', 'b', 'c'].map((id) => item(id, on(6, 8)))
    expect(packWeek(items, week, 3).hidden[0]).toBe(0)
    expect(packWeek(items, week, 3).bars).toHaveLength(3)
  })
  it('hides a long bar on each of its days when one of them is crowded', () => {
    const { bars, hidden } = packWeek(
      [
        item('a', on(6, 8), on(6, 9)),
        item('b', on(6, 8), on(6, 9)),
        item('c', on(6, 9), on(6, 9)),
      ],
      week,
      2,
    )
    expect(bars.map(({ item }) => item.id)).toEqual(['a'])
    expect(hidden.slice(0, 3)).toEqual([1, 2, 0])
  })
  it('always shows the place of a dragged item, and moves nothing for it', () => {
    const draft = item('draft', on(6, 8), on(6, 9))
    const at = (ids: readonly string[], lines: number) =>
      draftBar(
        draft,
        week,
        packWeek(
          ids.map((id) => item(id, on(6, 9))),
          week,
          lines,
        ),
        lines,
      )
    expect(at([], 3)).toMatchObject({ column: 0, span: 2, line: 0 })
    expect(at(['a'], 3)).toMatchObject({ line: 1 })
    expect(at(['a', 'b', 'c'], 3)).toMatchObject({ line: 2 })
    expect(at(['a', 'b', 'c', 'd'], 3)).toMatchObject({ line: 2 })
    expect(
      draftBar(item('far', on(6, 20)), week, { bars: [], hidden: [] }, 3),
    ).toBeUndefined()
  })
})

describe('dragging', () => {
  const bar = item('a', on(6, 29), on(7, 1))
  const phase = 'moving'
  it('moves both dates by whole days', () => {
    expect(
      draftOf({
        item: bar,
        phase,
        part: 'bar',
        from: on(6, 30),
        at: on(7, 2),
      }),
    ).toEqual({ start: on(7, 1), end: on(7, 3) })
  })
  it('asks for nothing where it began', () => {
    const from = on(6, 30)
    expect(
      draftOf({ item: bar, phase, part: 'bar', from, at: from }),
    ).toBeUndefined()
    expect(draftOf({ item: bar, phase, part: 'end', from })).toBeUndefined()
    expect(
      draftOf({
        item: bar,
        phase: 'given-up',
        part: 'end',
        from,
        at: on(6, 2),
      }),
    ).toBeUndefined()
  })
  it('stops one end at the other', () => {
    expect(
      draftOf({
        item: bar,
        phase,
        part: 'start',
        from: on(6, 29),
        at: on(7, 9),
      }),
    ).toEqual({ start: on(7, 1), end: on(7, 1) })
    expect(
      draftOf({ item: bar, phase, part: 'end', from: on(7, 1), at: on(6, 2) }),
    ).toEqual({ start: on(6, 29), end: on(6, 29) })
  })
})
