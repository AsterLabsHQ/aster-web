import { expect, it, vi } from 'vitest'
import {
  createFeed,
  createPatience,
  itemChanged,
  listChanged,
  type Listener,
  type News,
} from '../../domains/work-items/src/live/feed'
import type { ChangesPage } from '../../domains/work-items/src/live/api'
import {
  createWatch,
  type Next,
  type WatchHost,
} from '../../packages/platform/src/watch'

function createHost() {
  let now = 0
  let awake = true
  const wakes = new Set<() => void>()
  const timers = new Map<object, { at: number; task: () => void }>()
  const host: WatchHost = {
    awake: () => awake,
    onWake: (wake) => {
      wakes.add(wake)
      return () => {
        wakes.delete(wake)
      }
    },
    after: (ms, task) => {
      const key = {}
      timers.set(key, { at: now + ms, task })
      return () => {
        timers.delete(key)
      }
    },
  }
  return {
    host,
    // The waiting times that are left.
    waits: () => [...timers.values()].map(({ at }) => at - now),
    listening: () => wakes.size,
    pass: async (ms: number) => {
      now += ms
      for (const [key, { at, task }] of [...timers])
        if (at <= now) {
          timers.delete(key)
          task()
        }
      await vi.waitFor(() => undefined)
    },
    look: async (next: boolean) => {
      awake = next
      for (const wake of [...wakes]) wake()
      await vi.waitFor(() => undefined)
    },
  }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

it('asks at once and then every five seconds, and waits longer after each failure', async () => {
  const { host, waits, pass } = createHost()
  const answers: Next[] = [
    'later',
    ...Array.from({ length: 6 }, () => 'failed' as const),
    'later',
  ]
  const ask = vi.fn(() => Promise.resolve(answers.shift() ?? 'stop'))
  createWatch(ask, host).join({})
  await settle()
  const seen = [waits()]
  for (let index = 0; index < 7; index++) {
    await pass(waits()[0] ?? 0)
    await settle()
    seen.push(waits())
  }
  expect(seen).toEqual([
    [5000],
    [5000],
    [10000],
    [20000],
    [40000],
    [60000],
    [60000],
    [5000],
  ])
  await pass(5000)
  await settle()
  // Nothing comes after the end.
  expect(waits()).toEqual([])
})

it('counts a request that breaks as a failure', async () => {
  const { host, waits } = createHost()
  createWatch(() => Promise.reject(new Error('Offline')), host).join({})
  await settle()
  expect(waits()).toEqual([5000])
})

it('asks nothing while nobody looks, and at once when somebody looks again', async () => {
  const { host, pass, look, waits } = createHost()
  const ask = vi.fn(() => Promise.resolve<Next>('later'))
  createWatch(ask, host).join({})
  await settle()
  await look(false)
  await pass(5000)
  await settle()
  expect(ask).toHaveBeenCalledTimes(1)
  expect(waits()).toEqual([])
  await look(true)
  await settle()
  expect(ask).toHaveBeenCalledTimes(2)
})

it('is one watch for everybody, and ends with the last one', async () => {
  const { host, waits, listening } = createHost()
  const asked: string[][] = []
  const { join } = createWatch<string>((listeners) => {
    asked.push([...listeners])
    return Promise.resolve('later')
  }, host)
  const first = join('list')
  const second = join('item')
  await settle()
  // The question reads who listens when it is asked, and nobody asks twice.
  expect(asked).toEqual([['list']])
  expect(first()).toBe(false)
  expect(waits()).toHaveLength(1)
  expect(second()).toBe(true)
  expect(waits()).toEqual([])
  expect(listening()).toBe(0)
})

const signal = new AbortController().signal
const page = (cursor: string, more: Partial<ChangesPage> = {}) => ({
  cursor,
  hasMore: false,
  configRevision: 3,
  items: [],
  unavailableIds: [],
  ...more,
})
function listen(ids: readonly string[]) {
  const news: News[] = []
  const listener: Listener = {
    ids: () => ids,
    onNews: (one) => {
      news.push(one)
    },
  }
  return { news, listener }
}

it('starts in silence, names what the pages show and tells several answers as one', async () => {
  const read = vi
    .fn()
    .mockResolvedValueOnce(page('one'))
    .mockResolvedValueOnce(
      page('two', { hasMore: true, items: [{ id: 'a', revision: '1' }] }),
    )
    .mockResolvedValueOnce(
      page('three', {
        items: [{ id: 'a', revision: '2' }],
        unavailableIds: ['b'],
      }),
    )
  const ask = createFeed(read)
  const list = listen(['a', 'b'])
  const item = listen(['b', 'c'])
  const all = new Set([list.listener, item.listener])
  expect(await ask(all, signal)).toBe('later')
  expect(list.news).toEqual([])
  expect(await ask(all, signal)).toBe('again')
  expect(list.news).toEqual([])
  expect(await ask(all, signal)).toBe('later')
  expect(read.mock.calls.map(([question]) => question as unknown)).toEqual([
    { ids: ['a', 'b', 'c'] },
    { cursor: 'one', ids: ['a', 'b', 'c'] },
    { cursor: 'two', ids: ['a', 'b', 'c'] },
  ])
  expect(item.news).toEqual([
    {
      everything: false,
      items: new Map([['a', '2']]),
      unavailable: new Set(['b']),
      configRevision: 3,
    },
  ])
  expect(list.news).toEqual(item.news)
})

it('starts again when the server forgot the place, and everything counts as old', async () => {
  const read = vi
    .fn()
    .mockResolvedValueOnce(page('one'))
    .mockResolvedValueOnce('expired')
    .mockResolvedValueOnce(page('nine'))
    .mockResolvedValueOnce('failed')
    .mockResolvedValueOnce('gone')
  const ask = createFeed(read)
  const { news, listener } = listen([])
  const all = new Set([listener])
  const next = []
  for (let index = 0; index < 5; index++) next.push(await ask(all, signal))
  expect(next).toEqual(['later', 'again', 'later', 'failed', 'stop'])
  expect(read.mock.calls[2]?.[0]).toEqual({ ids: [] })
  // Once after the new start, and once when the project went away.
  expect(news.map(({ everything }) => everything)).toEqual([true, true])
})

it('says nothing when the project was never there, and never starts again without an end', async () => {
  const { news, listener } = listen([])
  const all = new Set([listener])
  expect(await createFeed(() => Promise.resolve('gone'))(all, signal)).toBe(
    'stop',
  )
  expect(await createFeed(() => Promise.resolve('expired'))(all, signal)).toBe(
    'failed',
  )
  expect(news).toEqual([])
})

const news = (more: Partial<News>): News => ({
  everything: false,
  items: new Map(),
  unavailable: new Set(),
  configRevision: 1,
  ...more,
})

it('reads a list again only for something that it does not have yet', () => {
  const rows = new Map([['a', '2']])
  const old = (more: Partial<News>) =>
    listChanged(news(more), (id) => rows.get(id))
  expect(old({})).toBe(false)
  // The own save of the person.
  expect(old({ items: new Map([['a', '2']]) })).toBe(false)
  expect(old({ items: new Map([['a', '3']]) })).toBe(true)
  // It can belong to the list now.
  expect(old({ items: new Map([['z', '1']]) })).toBe(true)
  expect(old({ unavailable: new Set(['a']) })).toBe(true)
  expect(old({ everything: true })).toBe(true)
})

it('tells a change of the item from one around it', () => {
  const old = (more: Partial<News>) => itemChanged(news(more), 'a', '2')
  expect(old({ items: new Map([['b', '1']]) })).toBeUndefined()
  expect(old({ items: new Map([['a', '2']]) })).toBe('around')
  expect(old({ items: new Map([['a', '3']]) })).toBe('item')
  expect(old({ unavailable: new Set(['a']) })).toBe('item')
  expect(old({ everything: true })).toBe('item')
})

it('waits for the end of an edit, and then does only the last thing', () => {
  const done: string[] = []
  const { run, setBusy } = createPatience()
  run(() => done.push('free'))
  setBusy(true)
  run(() => done.push('first'))
  run(() => done.push('last'))
  expect(done).toEqual(['free'])
  setBusy(false)
  setBusy(false)
  expect(done).toEqual(['free', 'last'])
})
