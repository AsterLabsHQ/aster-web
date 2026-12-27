import { expect, it } from 'vitest'
import {
  visibleActions,
  menuGroups,
  type WidthSlot,
} from '../../packages/ui/src/bulk-layout'

function widths(frame: number, actions: number[]) {
  const sizes = new Map<WidthSlot, number>([
    ['frame', frame],
    ['fixed', 100],
    ['menu', 30],
  ])
  actions.forEach((width, index) => {
    sizes.set(index, width)
  })
  return sizes
}

it('fits the most important actions and reserves room for a mandatory menu', () => {
  const sizes = widths(240, [60, 60, 20])
  expect(visibleActions(3, 0, sizes)).toBe(3)
  expect(visibleActions(3, 0, sizes, 2)).toBe(1)
  expect(visibleActions(4, 0, widths(400, [50, 60, 70, 80]), 3)).toBe(3)
  expect(visibleActions(3, 1, sizes)).toBe(1)
  expect(visibleActions(2, 0, sizes)).toBe(2)
  expect(visibleActions(0, 2, sizes)).toBe(0)
})

it('settles exact fits before paint and never shows more than five actions', () => {
  expect(visibleActions(6, 0, widths(1000, [60, 60, 60, 60, 60, 60]))).toBe(5)
  expect(visibleActions(3, 0, widths(250, [60, 60, 80]))).toBe(2)
  expect(visibleActions(3, 0, widths(249, [60, 60, 80]))).toBe(1)
  expect(visibleActions(1, 0, new Map())).toBe(0)
})

it('keeps groups in the order of their first remaining command', () => {
  const edit = { id: 'update', group: 'fields' }
  const step = { id: 'status', group: 'workflow' }
  const assign = { id: 'mine', group: 'fields' }
  expect(menuGroups([edit, step, assign])).toEqual([
    { id: edit.id, actions: [edit, assign] },
    { id: step.id, actions: [step] },
  ])
})
