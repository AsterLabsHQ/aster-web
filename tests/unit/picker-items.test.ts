import { expect, it } from 'vitest'
import {
  changedId,
  chosenFirst,
  disabledChoice,
  filterChoices,
  idOf,
  labelOf,
  visibleChoices,
  type Choice,
} from '../../packages/ui/src/picker-items'

const a = { kind: 'option', id: 'a', label: 'Alpha', disabled: true } as const
const b = { kind: 'person', id: 'b', label: 'Blake' } as const
const c = { kind: 'option', id: 'c', label: 'Gamma' } as const
const d = { kind: 'option', id: 'd', label: 'Delta' } as const
const choices: readonly Choice[] = [a, b, c, d]

it('filters by label and keeps the opening partition in catalog order', () => {
  expect(filterChoices(choices, 'LA')).toEqual([b])
  expect(filterChoices(choices, 'z')).toEqual([])
  expect(chosenFirst(choices, [d, b])).toEqual([b, d, a, c])
  expect(chosenFirst(filterChoices(choices, 'l'), [d, b])).toEqual([b, d, a])
  expect(chosenFirst(choices, [])).toBe(choices)
  const person = { memberId: '42', name: 'Ari' }
  expect(labelOf(person)).toBe('Ari')
  expect(idOf(person)).toBe('42')
})

it('only enables disabled values for removal in the current selection', () => {
  expect(disabledChoice(a)).toBe(true)
  expect(disabledChoice(a, new Set(['a']))).toBe(false)
  expect(disabledChoice(a, new Set(['b']))).toBe(true)
  expect(disabledChoice(b)).toBe(false)
  expect(changedId(null, ['a'])).toBeUndefined()
  expect(changedId('b', ['a'])).toBe('b')
  expect(changedId(['b', 'c'], ['a', 'b', 'c'])).toBe('a')
  expect(changedId(['a', 'b', 'c'], ['a', 'b'])).toBe('c')
})

it('fits the longest prefix with its localized overflow and releases the count for an exact fit', () => {
  const chips = [31, 25, 15]
  function fit(width: number | undefined) {
    return visibleChoices(
      chips.length,
      width,
      (index) => chips.at(index),
      (hidden) => (hidden === 2 ? 25 : 19),
    )
  }
  expect(fit(undefined)).toBe(0)
  expect(fit(55)).toBe(0)
  expect(fit(56)).toBe(1)
  expect(fit(70)).toBe(1)
  expect(fit(71)).toBe(3)
  expect(
    visibleChoices(
      2,
      80,
      () => undefined,
      () => 10,
    ),
  ).toBe(0)
})

it('preserves the grid thresholds with a final tag narrower than the preceding slots', () => {
  function fit(width: number) {
    return visibleChoices(
      3,
      width - 17,
      (index) => (index === 2 ? 80 : 84),
      () => 40,
    )
  }
  expect(fit(140)).toBe(0)
  expect(fit(141)).toBe(1)
  expect(fit(225)).toBe(2)
  expect(fit(264)).toBe(2)
  expect(fit(265)).toBe(3)
})
