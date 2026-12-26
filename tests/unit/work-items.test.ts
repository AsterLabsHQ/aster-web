import { expect, it } from 'vitest'
import { isAmount } from '../../domains/work-items/src/fields/numbers'
import { isWebAddress } from '../../packages/ui/src/text-checks'

it.each(['0', '8', '1.5', '0.25', '8760', '8759.99'])(
  'accepts %j as an estimate',
  (value) => {
    expect(isAmount(value, 'hours')).toBe(true)
  },
)

it.each([
  '',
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
  expect(isAmount(value, 'hours')).toBe(false)
})

it.each([
  ['0', true],
  ['99.5', true],
  ['100', true],
  ['100.00', true],
  ['99.99', true],
  ['99.999', false],
  ['100.5', false],
  ['101', false],
  ['-1', false],
])('%j as a percentage: %j', (value, valid) => {
  expect(isAmount(value, 'percent')).toBe(valid)
})

it.each([
  ['-12.5', true],
  ['123456789012345', true],
  ['0.123456', true],
  ['0.1234567', false],
  ['1234567890123456', false],
  ['--1', false],
  ['1e3', false],
])('%j as a number: %j', (value, valid) => {
  expect(isAmount(value, undefined)).toBe(valid)
})

it.each([
  ['https://aster.example', true],
  ['HTTP://aster.example:8080/a?b=c#d', true],
  ['aster.example', false],
  ['javascript:alert(1)', false],
  ['https://', false],
  ['https://user@aster.example', false],
  ['https://aster.example/a b', false],
])('%j as a web address: %j', (value, valid) => {
  expect(isWebAddress(value)).toBe(valid)
})
