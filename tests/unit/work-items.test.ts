import { expect, it } from 'vitest'
import { isEstimate } from '../../domains/work-items/src/estimate'

it.each(['', '0', '8', '1.5', '0.25', '9999', '9999.99'])(
  'accepts %j as an estimate',
  (value) => {
    expect(isEstimate(value)).toBe(true)
  },
)

it.each([
  ' ',
  ' 8',
  '8 ',
  '-1',
  '+1',
  '.5',
  '8.',
  '1.234',
  '10000',
  '1e3',
  '1,5',
  '８',
  '8h',
  '8\n',
])('refuses %j as an estimate', (value) => {
  expect(isEstimate(value)).toBe(false)
})
