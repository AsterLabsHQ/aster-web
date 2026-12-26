import { HttpError } from '@aster/transport'
import { sprintRefusal } from '../../domains/work-items/src/sprints/api'
import { afterEach, expect, it, vi } from 'vitest'
import { openSprints } from '../../apps/web/src/server/sprints'
import { burndownOf } from '../../domains/work-items/src/sprints/burndown'
import {
  itemsByGroup,
  sprintsByState,
} from '../../domains/work-items/src/sprints/groups'
import { record } from '../browser/records'
import { items, nextId, report, sprintId, sprints } from '../browser/sprints'

const { signal } = new AbortController()
const place = { projectId: 'apollo', recordId: sprintId }
const [sprint] = sprints
if (!sprint) throw Error('Missing sprint')
const day = (date: string, remaining?: number) => ({
  date,
  inScope: 4,
  ...(remaining !== undefined && { remaining }),
})
const committed = { itemCount: 4, estimateMinutes: 0 }
const burndown = (
  dueDate: string | undefined,
  dailyTrend: readonly ReturnType<typeof day>[],
  itemCount = 4,
) => {
  const { dueDate: _, ...undated } = { dueDate: '', ...sprint }
  return burndownOf({
    sprint: { ...undated, ...(dueDate !== undefined && { dueDate }) },
    committed: { ...committed, itemCount },
    dailyTrend,
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('starts with what was planned and goes on to the last day', () => {
  const chart = burndown('2026-12-04', [
    day('2026-12-01', 3),
    day('2026-12-02'),
  ])
  expect(chart).toEqual({
    points: [
      { remaining: 4, inScope: 4 },
      day('2026-12-01', 3),
      day('2026-12-02'),
      { date: '2026-12-03' },
      { date: '2026-12-04' },
    ],
    remaining: [4, 3, undefined, undefined, undefined],
    inScope: [4, 4, 4, undefined, undefined],
    guide: { from: 4, until: 4 },
  })
})

it('aims at the planned end of a sprint that takes longer', () => {
  const days = ['2026-12-01', '2026-12-02', '2026-12-03'].map((date) =>
    day(date, 2),
  )
  const late = burndown('2026-12-02', days)
  expect(late?.points).toHaveLength(4)
  expect(late?.guide).toEqual({ from: 4, until: 2 })
  // Its end was before its start.
  expect(burndown('2026-11-20', days)?.guide).toBeUndefined()
})

it('has nothing to aim at without an end, items, or an end in sight', () => {
  const days = [day('2026-12-01', 2)]
  expect(burndown(undefined, days)?.guide).toBeUndefined()
  expect(burndown('2026-12-03', days, 0)?.guide).toBeUndefined()
  const far = burndown('2030-12-03', days)
  expect(far?.guide).toBeUndefined()
  expect(far?.points).toHaveLength(2)
  expect(burndown('2026-12-03', [])).toBeUndefined()
})

it('shows running sprints first and leaves out states without any', () => {
  expect(
    sprintsByState([...sprints].reverse()).map(({ state }) => state),
  ).toEqual(['active', 'planned', 'completed'])
  expect(sprintsByState([sprint])).toEqual([
    { state: 'active', sprints: [sprint] },
  ])
})

it('counts whole groups and shows as many items as there is room for', () => {
  const shown = (most: number) =>
    itemsByGroup(items, most).map(({ group, count, items: rows }) => [
      group,
      count,
      rows.length,
    ])
  expect(shown(100)).toEqual([
    ['open', 4, 4],
    ['done', 3, 3],
    ['ended', 1, 1],
    ['removed', 1, 1],
  ])
  expect(shown(5)).toEqual([
    ['open', 4, 4],
    ['done', 3, 1],
  ])
  // It is no longer part of the sprint, whatever became of it.
  const [first] = items
  if (!first) throw Error('Missing item')
  expect(
    itemsByGroup([{ ...first, scope: 'removed', completed: true }], 1)[0]
      ?.group,
  ).toBe('removed')
})

it.each([
  [409, 'stale_revision', 'stale'],
  [409, 'sprint_target_unavailable', 'target'],
  [422, 'sprint_too_large', 'full'],
  [403, 'forbidden', 'forbidden'],
  [404, 'not_found', 'gone'],
  [500, 'internal', 'failed'],
])('reads the refusal %i %s', (status, code, refusal) => {
  expect(sprintRefusal(status, code)).toBe(refusal)
})

const server = () =>
  openSprints({
    token: () => 'csrf',
    guard: (answer) => answer,
    checkRights: () => Promise.resolve(),
  })
type Sent = { address: string; body: unknown }
function serve(reply: (sent: Sent) => [number, unknown]) {
  const sent: Sent[] = []
  vi.stubGlobal('fetch', (address: string, init?: RequestInit) => {
    const one = {
      address,
      body:
        typeof init?.body === 'string'
          ? (JSON.parse(init.body) as unknown)
          : undefined,
    }
    sent.push(one)
    const [status, json] = reply(one)
    return Promise.resolve(Response.json(json, { status }))
  })
  return sent
}
const revision = (letter: string) => letter.repeat(64)

it('moves on part by part with the revision of the part before', async () => {
  const parts = [
    { moved: [items[0]?.id], revision: revision('b'), remaining: 2 },
    {
      moved: [items[1]?.id],
      revision: revision('c'),
      skipped: [{ id: items[2]?.id, code: 'forbidden', message: '' }],
    },
  ]
  let next = 0
  const sent = serve(() => [200, { skipped: [], ...parts[next++] }])
  expect(await server().moveUnfinished(place, revision('a'), nextId)).toEqual({
    moved: 2,
    skipped: 1,
  })
  expect(sent.map(({ body }) => body)).toEqual([
    { revision: revision('a'), targetSprintId: nextId },
    { revision: revision('b'), targetSprintId: nextId },
  ])
})

it('stops when nothing more can move', async () => {
  const sent = serve(() => [
    200,
    {
      moved: [],
      skipped: [{ id: items[2]?.id }],
      revision: revision('b'),
      remaining: 5,
    },
  ])
  expect(
    await server().moveUnfinished(place, revision('a'), undefined),
  ).toEqual({ moved: 0, skipped: 1 })
  expect(sent.map(({ body }) => body)).toEqual([{ revision: revision('a') }])
})

it('says why the items stay', async () => {
  serve(() => [409, { code: 'stale_revision', message: '' }])
  expect(await server().moveUnfinished(place, revision('a'), nextId)).toBe(
    'stale',
  )
})

it('reads the revision before the numbers and offers the other sprints of the type', async () => {
  const sent = serve(({ address }) => {
    if (address.includes('sprint-report')) return [200, report]
    const state = new URL(address, 'http://localhost').searchParams.get('state')
    if (state !== null)
      return [200, { items: sprints.filter((one) => one.state === state) }]
    return [200, { ...record, id: sprintId, typeId: 'sprint', values: {} }]
  })
  expect(await server().leaving(place, signal)).toMatchObject({
    revision: record.revision,
    unfinished: 4,
    targets: [{ id: nextId }],
  })
  expect(sent[0]?.address).toMatch(/\/records\/[^/?]+$/)
  expect(
    sent.filter(({ address }) => address.includes('typeId=sprint')),
  ).toHaveLength(2)
})

it('knows no sprint behind another item, and passes on every other failure', async () => {
  for (const [status, code] of [
    [404, 'not_found'],
    [409, 'record_is_not_sprint'],
  ] as const) {
    serve(() => [status, { code, message: '' }])
    expect(await server().report(place, signal)).toBeNull()
  }
  serve(() => [500, { code: 'internal', message: '' }])
  await expect(server().report(place, signal)).rejects.toBeInstanceOf(HttpError)
})
