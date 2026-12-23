import { expect, it } from 'vitest'
import { createQueue } from '../../packages/platform/src/queue'
import { createRow } from '../../domains/work-items/src/record/row'

it('runs one step after the other, also after a failed one', async () => {
  const enqueue = createQueue()
  const seen: string[] = []
  const rejects: ((reason: Error) => void)[] = []
  const first = enqueue(() => {
    seen.push('first')
    return new Promise<undefined>((_, reject) => rejects.push(reject))
  })
  const second = enqueue(() => {
    seen.push('second')
    return Promise.resolve(2)
  })
  await Promise.resolve()
  await Promise.resolve()
  expect(seen).toEqual(['first'])
  rejects[0]?.(new Error('no'))
  await expect(first).rejects.toThrow('no')
  await expect(second).resolves.toBe(2)
  expect(seen).toEqual(['first', 'second'])
})

it('refuses the other saves of a row that lost its state', () => {
  const row = createRow()
  row.join('a')
  // The person decides again before the answer. What is kept does not matter now.
  row.join('b')
  expect(row.read()).toBe('a')
  row.move(undefined)
  row.leave()
  row.join('b')
  expect(row.read()).toBeUndefined()
  row.leave()
  row.leave()
  // The next row starts with the state that the person sees.
  row.join('b')
  expect(row.read()).toBe('b')
})
