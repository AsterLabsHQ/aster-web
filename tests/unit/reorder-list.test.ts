import { expect, test } from 'vitest'
import { moveItem, projectMove } from '../../packages/ui/src/reorder-list/order'

test('repeated moves keep the same item and stop at the ends', () => {
  const original = ['a', 'b', 'c']
  const middle = moveItem(original, 0, 1)
  const last = moveItem(middle, 1, 2)
  expect(last).toEqual(['b', 'c', 'a'])
  expect(moveItem(last, 2, 3)).toBe(last)
  expect(moveItem(last, 2, 0)).toEqual(original)
  expect(original).toEqual(['a', 'b', 'c'])
})

test('row motion is continuous across the midpoint of each adjacent slot', () => {
  const heights = [32, 40, 56]
  expect(projectMove(heights, 0, 19)?.to).toBe(0)
  const move = projectMove(heights, 0, 20)
  expect(move?.to).toBe(1)
  expect(move?.shift(0)).toBe(40)
  expect(move?.remainder).toBe(-20)
  expect(move?.shift(1)).toBe(-32)
  expect(move?.shift(2)).toBe(0)
  const up = projectMove(heights, 2, -100)
  expect(up?.shift(2)).toBe(-72)
  expect(up?.shift(0)).toBe(56)
  expect(up?.remainder).toBe(0)
  expect(projectMove([0, 40], 0, 20)).toBeUndefined()
})
