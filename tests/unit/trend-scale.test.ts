import { expect, it } from 'vitest'
import {
  drawTrend,
  ticksFor,
  type TrendLine,
} from '../../packages/ui/src/trend-scale'

const line = (
  values: TrendLine['values'],
  tone: TrendLine['tone'] = 'strong',
): TrendLine => ({ id: tone, name: tone, tone, values })
const drawn = (
  values: TrendLine['values'],
  tone?: TrendLine['tone'],
  guide?: { name: string; from: number; until: number },
) =>
  new Map(
    drawTrend(
      { width: 100, height: 50 },
      values.length,
      [0, 5, 10],
      [line(values, tone)],
      guide,
    ).map((path) => [path.tone, path.d]),
  )

it.each([
  [0, [0, 1]],
  [1, [0, 1]],
  [4, [0, 1, 2, 3, 4]],
  [7, [0, 2, 4, 6, 8]],
  [9, [0, 5, 10]],
  [21, [0, 10, 20, 30]],
  [1000, [0, 500, 1000]],
])('marks whole numbers from nothing to at least %i', (largest, ticks) => {
  expect(ticksFor([line([undefined, largest, 0])], undefined)).toEqual(ticks)
})

it('leaves room for a line to aim at that starts higher', () => {
  const guide = { name: 'Pace', from: 12, until: 3 }
  expect(ticksFor([line([2])], guide)).toEqual([0, 5, 10, 15])
  expect(ticksFor([], undefined)).toEqual([0, 1])
})

it('stands each day in the middle of its column', () => {
  const paths = drawn([10, 5, 0, 5], 'strong', {
    name: 'Pace',
    from: 10,
    until: 3,
  })
  expect(paths.get('strong')).toBe('M12.5 0L37.5 25L62.5 50L87.5 25')
  expect(paths.get('area')).toBe(
    'M12.5 0L37.5 25L62.5 50L87.5 25L87.5 50L12.5 50Z',
  )
  expect(paths.get('guide')).toBe('M12.5 0L87.5 50')
  expect(paths.get('grid')).toBe('M0 50H100M0 25H100M0 0H100')
  expect(paths.get('end')).toMatch(/^M83\.5 25a/)
})

it('never joins the days around one that nobody knows', () => {
  const paths = drawn([10, 10, undefined, 5, undefined])
  // A day on its own still shows.
  expect(paths.get('strong')).toBe('M10 0L30 0M70 25h0')
  expect(paths.get('end')).toMatch(/^M66 25a/)
})

it('draws nothing without a value, and a quiet line without its room', () => {
  const empty = drawn([undefined, undefined])
  expect(empty.get('strong')).toBe('')
  expect(empty.get('area')).toBe('')
  expect(empty.get('end')).toBe('')
  expect([...drawn([1, 2], 'quiet').keys()]).toEqual(['grid', 'quiet'])
})

it('waits for a size', () => {
  expect(
    drawTrend({ width: 0, height: 50 }, 1, [0, 1], [line([1])], undefined),
  ).toEqual([])
})
