import { expect, it } from 'vitest'
import {
  loadCells,
  overloadMarks,
  overloads,
} from '../../packages/timeline/src/load'
import { generateTicks } from '../../packages/timeline/src/scale'

const day = (date: number) => ({ year: 2026, month: 12, day: date })
// From Thursday the 3rd to Wednesday the 9th.
const load = {
  start: day(3),
  planned: [480, 600, 60, 0, 540, 0, 120],
  available: [480, 480, 0, 0, 480, 480, 480],
}
const range = { rangeStart: day(1), rangeEnd: day(13) }
const ticks = (scale: 'day' | 'week', width: number) =>
  generateTicks(
    range.rangeStart,
    range.rangeEnd,
    scale,
    width,
    day(4),
    () => false,
  ).lower

it('joins the days with too much work, also on a day off', () => {
  expect(overloads(load)).toEqual([
    { start: day(4), end: day(5), days: 2 },
    { start: day(7), end: day(7), days: 1 },
  ])
  expect(overloads({ ...load, available: [] })).toHaveLength(3)
  expect(overloads({ ...load, planned: [] })).toEqual([])
})

it('gives each step of the scale the sum of its days', () => {
  expect(
    loadCells(load, ticks('day', 40)).map(({ x, width, planned, over }) => [
      x,
      width,
      planned,
      over,
    ]),
  ).toEqual([
    [80, 40, 480, false],
    [120, 40, 600, true],
    [160, 40, 60, true],
    [240, 40, 540, true],
    [320, 40, 120, false],
  ])
  // The first week has more work than time, the second one has room left.
  expect(
    loadCells(load, ticks('week', 20)).map(({ planned, over }) => [
      planned,
      over,
    ]),
  ).toEqual([
    [1140, true],
    [660, false],
  ])
})

it('marks the exact days, and only those in the range', () => {
  expect(
    overloadMarks(load, range, 20).map(({ x, width }) => [x, width]),
  ).toEqual([
    [60, 40],
    [120, 20],
  ])
  expect(overloadMarks(load, { ...range, rangeStart: day(5) }, 20)).toEqual([
    expect.objectContaining({ x: 0, width: 20 }),
    expect.objectContaining({ x: 40, width: 20 }),
  ])
})
