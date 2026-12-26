import { afterEach, expect, it, vi } from 'vitest'
import { connectMyWork } from '@aster/transport/my-work'
import { workItems } from '../browser/my-work'

const { signal } = new AbortController()
const api = connectMyWork(() => 'csrf')
const byDate: Parameters<typeof api.listMyWork>[0] = {
  sort: 'dueDate',
  includeCompleted: false,
  handlingStates: [],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('keeps the sort, finished choice and opaque cursor and strips unused fields', async () => {
  const item = {
    ...workItems[0],
    statusColor: 'silver',
    statusCategory: 'paused',
    reasons: [
      {
        kind: 'reviewer',
        handlingState: 'handed_over',
        dueDate: workItems[0].dueDate,
      },
    ],
  }
  const fetch = vi.fn((_address: string) =>
    Promise.resolve(Response.json({ items: [item], nextCursor: 'next' })),
  )
  vi.stubGlobal('fetch', fetch)
  const result = await api.listMyWork(
    {
      sort: 'project',
      includeCompleted: true,
      handlingStates: ['waiting_for_me', 'frozen'],
      cursor: 'a+b/c=d',
    },
    signal,
  )
  expect(fetch.mock.calls[0]?.[0]).toEqual(
    '/open/v1/my-work?limit=50&sort=project&includeCompleted=true&handlingStates=waiting_for_me&handlingStates=frozen&cursor=a%2Bb%2Fc%3Dd',
  )
  expect(result).toMatchObject({
    items: [
      {
        statusColor: 'silver',
        statusCategory: 'paused',
        reasons: item.reasons,
      },
    ],
    nextCursor: 'next',
  })
  expect(result.items[0]?.record).not.toHaveProperty('values')
  await expect(
    api.listMyWork({ ...byDate, cursor: 'later' }, signal),
  ).resolves.toEqual(result)
})

it('requires totals on the first page by date only when there is work', async () => {
  const items = [workItems[0]]
  const { dueDate } = workItems[0]
  for (const reply of [
    { items },
    { items, dueDates: [] },
    { items, dueDates: [{ count: 1 }] },
    { items, dueDates: [{ dueDate, count: 0 }] },
    { items, dueDates: [{ dueDate, count: 1, extra: true }] },
    { items, dueDates: [{ dueDate, count: 1 }], summary: { frozen: 1 } },
  ]) {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json(reply)))
    await expect(api.listMyWork(byDate, signal)).rejects.toThrow()
  }
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ items: [] })))
  await expect(api.listMyWork(byDate, signal)).resolves.toEqual({ items: [] })
})

it('rejects invalid dates, incomplete nodes and extra fields in a reason', async () => {
  for (const invalid of [
    { dueDate: '2026-02-29' },
    { statusCategory: '' },
    { reasons: [] },
    { reasons: [{ kind: '' }] },
    { reasons: [{ kind: 'node', nodeId: 'review' }] },
    { reasons: [{ kind: 'node', nodeName: 'Review' }] },
    { reasons: [{ kind: 'assignee', dueDate: 'tomorrow' }] },
    { reasons: [{ kind: 'assignee', extra: true }] },
  ]) {
    const items = [{ ...workItems[0], ...invalid }]
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ items })))
    await expect(
      api.listMyWork({ ...byDate, sort: 'project' }, signal),
    ).rejects.toThrow()
  }
})
