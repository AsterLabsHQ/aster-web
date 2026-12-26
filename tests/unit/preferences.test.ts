import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { connectPreferences } from '@aster/transport/preferences'
import { openPreferences } from '../../apps/web/src/server/preferences'
import { replacement } from '../../domains/inbox/src/data/preferences'
import {
  groups,
  mergeSelection,
  toggleKind,
} from '../../domains/inbox/src/preferences/topics'
import { timeZone, timeZones } from '../../packages/ui/src/time-zones'

const { signal } = new AbortController()
const token = () => 'current-token'
const api = connectPreferences(token)
const email = {
  mode: 'daily' as const,
  address: 'm***@example.test',
  kinds: ['comment_mention', 'future_mail'],
  dailyHour: 0,
  timeZone: 'Asia/Singapore',
}
const original = {
  revision: 0,
  mutedKinds: ['future_kind', 'work_item_due'],
  mutedProjectIds: ['hidden', 'apollo'],
  email,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('round-trips newer kinds, undisclosed projects and the stored schedule', async () => {
  const requests: { method: string | undefined; body: unknown }[] = []
  const saved = {
    ...original,
    revision: 1,
    mutedKinds: ['future_kind'],
  }
  const nextEmail = {
    mode: 'instant' as const,
    kinds: ['future_mail', 'work_item_assigned'],
    dailyHour: 0,
    timeZone: 'Asia/Singapore',
  }
  const changed = {
    ...saved,
    revision: 2,
    mutedProjectIds: ['hidden', 'new'],
    email: { ...nextEmail, address: email.address },
  }
  const answers = [original, saved, changed]
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    expect(path).toBe('/open/v1/me/notification-preferences')
    const headers = new Headers(init.headers)
    expect(headers.get('X-CSRF-Token')).toBe(
      init.method === 'PUT' ? token() : null,
    )
    expect(headers.has('Idempotency-Key')).toBe(false)
    const body: unknown =
      typeof init.body === 'string' ? JSON.parse(init.body) : null
    requests.push({ method: init.method, body })
    return Promise.resolve(Response.json(answers.shift()))
  })

  const base = await api.readPreferences(signal)
  const first = await api.updatePreferences(
    replacement(base, {
      mutedKinds: toggleKind(base.mutedKinds, 'work_item_due', true),
    }),
  )
  expect(first).toEqual(saved)
  const second = await api.updatePreferences(
    replacement(first, {
      mutedProjectIds: mergeSelection(
        first.mutedProjectIds,
        [{ id: 'apollo' }, { id: 'new' }],
        [{ id: 'new' }],
      ),
      email: {
        mode: 'instant',
        kinds: mergeSelection(
          first.email.kinds,
          [{ id: 'comment_mention' }, { id: 'work_item_assigned' }],
          [{ id: 'work_item_assigned' }],
        ),
      },
    }),
  )
  expect(second).toEqual(changed)
  expect(requests).toEqual([
    { method: 'GET', body: null },
    {
      method: 'PUT',
      body: {
        expectedRevision: 0,
        mutedKinds: ['future_kind'],
        mutedProjectIds: ['hidden', 'apollo'],
      },
    },
    {
      method: 'PUT',
      body: {
        expectedRevision: 1,
        mutedKinds: ['future_kind'],
        mutedProjectIds: ['hidden', 'new'],
        email: nextEmail,
      },
    },
  ])
  expect(toggleKind(second.mutedKinds, 'work_item_due', false)).toEqual(
    original.mutedKinds,
  )
  expect(mergeSelection(['hidden'], [{ id: 'apollo' }], [])).toEqual(['hidden'])
})

it('requires the contract’s controls and rejects unknown fields in closed objects', async () => {
  for (const invalid of [
    { revision: -1 },
    { revision: 1.5 },
    { mutedKinds: ['comment_mention'] },
    { mutedKinds: [true] },
    { mutedKinds: [''] },
    { mutedKinds: ['new', 'new'] },
    { mutedProjectIds: ['a/b'] },
    { mutedProjectIds: ['a', 'a'] },
    { mutedProjectIds: Array.from({ length: 201 }, (_, i) => String(i)) },
    { email: { ...email, kinds: ['x', 'x'] } },
    {
      email: {
        ...email,
        kinds: Array.from({ length: 51 }, (_, i) => String(i)),
      },
    },
    { email: { ...email, mode: 'weekly' } },
    { email: { ...email, timeZone: '' } },
    { email: { ...email, dailyHour: 24 } },
    { email: { ...email, address: null } },
    { email: { ...email, other: true } },
    { other: true },
  ]) {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ ...original, ...invalid })),
    )
    await expect(api.readPreferences(signal)).rejects.toThrow()
  }
})

it('blocks writes with restricted kinds, invalid revisions or the masked address', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const body = replacement(original, {})
  for (const invalid of [
    { expectedRevision: -1 },
    { mutedKinds: ['space_access_review'] },
    { mutedKinds: ['agent_question'] },
    { mutedProjectIds: ['repeated', 'repeated'] },
    { email },
    { email: { mode: email.mode, dailyHour: -1 } },
    { extra: 'wrong' },
  ]) {
    await expect(
      api.updatePreferences({ ...body, ...invalid }),
    ).rejects.toThrow('TRANSPORT_BODY')
  }
  await expect(
    connectPreferences(() => undefined).updatePreferences(body),
  ).rejects.toThrow('TRANSPORT_CSRF')
  expect(send).not.toHaveBeenCalled()
})

it('reports refusals without retrying the replacement', async () => {
  const server = openPreferences({
    token,
    guard: (answer) => answer,
    checkRights: () => Promise.resolve(),
  })
  for (const [status, code, reason] of [
    [400, 'invalid_request', 'invalid'],
    [403, 'forbidden', 'forbidden'],
    [409, 'stale_revision', 'conflict'],
  ] as const) {
    const send = vi.fn(() =>
      Promise.resolve(Response.json({ code, message: '' }, { status })),
    )
    vi.stubGlobal('fetch', send)
    expect(await server.save(replacement(original, {}))).toBe(reason)
    expect(send).toHaveBeenCalledOnce()
  }
})

it('lists each kind once and locks exactly those that cannot be muted', () => {
  const {
    components: { schemas },
  } = JSON.parse(
    readFileSync('packages/transport/contract/openapi.json', 'utf8'),
  ) as {
    components: {
      schemas: {
        MutableNotificationKind: { enum: string[] }
        EmailNotificationKind: { enum: string[] }
      }
    }
  }
  const byKind = (group: (typeof groups)[number]) =>
    group.topics.map(([kind]) => kind)
  expect(groups.flatMap(byKind).sort()).toEqual(
    schemas.EmailNotificationKind.enum.sort(),
  )
  expect(
    groups
      .filter(({ locked }) => !locked)
      .flatMap(byKind)
      .sort(),
  ).toEqual(schemas.MutableNotificationKind.enum.sort())
})

it('keeps a stored zone the browser does not know and offers UTC once', () => {
  const zone = 'Example/New-Zone'
  expect(timeZone(zone)).toEqual({ kind: 'option', id: zone, label: zone })
  expect(timeZones(zone).at(0)).toEqual(timeZone(zone))
  expect(timeZones('UTC').filter(({ id }) => id === 'UTC')).toEqual([
    timeZone('UTC'),
  ])
  expect(timeZone('Asia/Singapore').label).toContain('GMT+08:00')
})
