import { queryScope, type Reading } from '@aster/platform'
import { expect, it, vi } from 'vitest'
import {
  answerQueries,
  collectAnswers,
} from '../../packages/platform/src/answers'

const person = {
  tenantId: 'north',
  memberId: 'maya',
  name: 'Maya',
  tenantAdmin: false,
}
const group = { concurrency: 4 }

function open(epoch = 1) {
  const scope = queryScope(person, epoch)
  const started: string[] = []
  const finish = new Map<string, (value: string | Error) => void>()
  function reading(id: string): Reading<string> {
    return {
      kind: 'metadata',
      name: ['project', id],
      staleTime: 60_000,
      read: (signal) =>
        new Promise((resolve, reject) => {
          started.push(id)
          signal.addEventListener('abort', () => {
            reject(new Error('cancelled'))
          })
          finish.set(id, (value) => {
            if (value instanceof Error) reject(value)
            else resolve(value)
          })
        }),
    }
  }
  return {
    scope,
    started,
    finish,
    ask: (...ids: string[]) =>
      answerQueries(scope, group, ids.map(reading), (value) => value).map(
        (options) => scope.client.query(options),
      ),
  }
}

it('keeps each answer under its own session key as the list grows and reorders', async () => {
  const { scope, ask, started, finish } = open()
  const initial = ask('a', 'b')
  finish.get('a')?.('Apollo')
  await initial.at(0)
  const more = ask('b', 'c', 'a')
  expect(started).toEqual(['a', 'b', 'c'])
  expect(scope.client.getQueryData(scope.key('metadata', 'project', 'a'))).toBe(
    'Apollo',
  )
  await expect(more.at(2)).resolves.toBe('Apollo')
  finish.get('c')?.('Calypso')
  finish.get('b')?.('Boreas')
  await expect(Promise.all(more)).resolves.toEqual([
    'Boreas',
    'Calypso',
    'Apollo',
  ])
  await expect(Promise.all(initial)).resolves.toEqual(['Apollo', 'Boreas'])
  scope.retire()()
})

it('shares four slots across readers, releasing a slot on either success or failure', async () => {
  const { scope, ask, started, finish } = open()
  const table = ask('a', 'b', 'c')
  const editor = ask('b', 'd', 'e', 'f')
  const all = Promise.allSettled([...table, ...editor])
  expect(started).toEqual(['a', 'b', 'c', 'd'])
  finish.get('a')?.(new Error('offline'))
  await expect(table.at(0)).rejects.toThrow('offline')
  expect(started).toEqual(['a', 'b', 'c', 'd', 'e'])
  finish.get('e')?.('E')
  await editor.at(2)
  expect(started).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  for (const id of ['b', 'c', 'd', 'f']) finish.get(id)?.(id)
  expect((await all).filter((one) => one.status === 'rejected')).toHaveLength(1)
  scope.retire()()
})

it('skips cancelled work and isolates a new session from the old queue', async () => {
  const { scope, ask, started, finish } = open()
  const waiting = Promise.allSettled(ask('a', 'b', 'c', 'd', 'e', 'f', 'g'))
  const other = open(2)
  const next = other.ask('a')
  expect(other.started).toEqual(['a'])
  await scope.client.cancelQueries({
    queryKey: scope.key('metadata', 'project', 'e'),
  })
  finish.get('c')?.('C')
  await vi.waitFor(() => {
    expect(started).toEqual(['a', 'b', 'c', 'd', 'f'])
  })
  scope.retire()()
  await waiting
  expect(started).toEqual(['a', 'b', 'c', 'd', 'f'])
  other.finish.get('a')?.('new')
  await expect(Promise.all(next)).resolves.toEqual(['new'])
  other.scope.retire()()
})

it('keeps previous values and retries only failed reads, including failed refreshes', () => {
  const untouched = vi.fn(() => Promise.resolve())
  const initial = vi.fn(() => Promise.resolve())
  const refresh = vi.fn(() => Promise.resolve())
  const ready = {
    data: 'A',
    isFetching: false,
    isError: false,
    refetch: untouched,
  }
  const pending = { ...ready, data: undefined, isFetching: true }
  const { values, loading, retry } = collectAnswers(
    ['a', 'b', 'c', 'd', 'e'],
    [
      ready,
      { ...ready, data: undefined, isError: true, refetch: initial },
      pending,
      { ...ready, data: 'D', isError: true, refetch: refresh },
      { ...ready, data: 'E', isFetching: true },
    ],
  )
  expect([...values]).toEqual([
    ['a', 'A'],
    ['d', 'D'],
    ['e', 'E'],
  ])
  expect([...loading]).toEqual(['c'])
  retry?.()
  expect(initial).toHaveBeenCalledOnce()
  expect(refresh).toHaveBeenCalledOnce()
  expect(untouched).not.toHaveBeenCalled()
  expect(collectAnswers(['a', 'c'], [ready, pending]).retry).toBeUndefined()
})
