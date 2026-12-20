import { expect, test } from 'vitest'
import { settle } from '../../packages/ui/src/use-delayed-value'

test('an answer to an earlier change leaves the later ones on their way', () => {
  expect(settle(['a', 'ab', 'abc'], 'a')).toEqual(['ab', 'abc'])
  expect(settle(['abc'], 'abc')).toEqual([])
})

test('a caller that skips a value does not keep it as its own', () => {
  const rest = settle(['a', 'ab'], 'ab')
  expect(rest).toEqual([])
  expect(settle(rest ?? [], 'a')).toBeUndefined()
})

test('a value that was never sent is a change from outside', () => {
  expect(settle(['a'], 'other')).toBeUndefined()
  expect(settle([], 'a')).toBeUndefined()
})
