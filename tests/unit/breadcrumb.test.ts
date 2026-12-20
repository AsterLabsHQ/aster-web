import { expect, it } from 'vitest'
import { fitPath } from '../../packages/ui/src/breadcrumb-fit'

it('moves the middle in path order before the root, including the cost of the menu', () => {
  const fit = (width: number) => fitPath(width, 25, [45, 35, 50], 80)
  expect(fit(210)).toEqual({ hidden: 0, clipped: false })
  expect(fit(200)).toEqual({ hidden: 1, clipped: false })
  expect(fit(199.75)).toEqual({ hidden: 2, clipped: false })
  expect(fit(150)).toEqual({ hidden: 2, clipped: false })
  expect(fit(149)).toEqual({ hidden: 3, clipped: false })
  expect(fit(105)).toEqual({ hidden: 3, clipped: false })
  expect(fit(104)).toEqual({ hidden: 3, clipped: true })
})
it('cuts a lone title without a menu and skips a middle item narrower than the menu', () => {
  expect(fitPath(65, 30, [], 75)).toEqual({ hidden: 0, clipped: true })
  expect(fitPath(144, 30, [50, 20], 75)).toEqual({ hidden: 2, clipped: false })
})
