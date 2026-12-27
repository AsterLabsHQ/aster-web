import { expect, it, vi } from 'vitest'
import type { Cancellation, Token } from '@aster/transport'
import { connectSpaceChannels } from '@aster/transport/channels'
import { bytes } from '../../packages/ui/src/text-checks'
import { connectAutomation } from '@aster/transport/automation'

export const channelId = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91'
const spaceId = 'design'
const target = { spaceId, channelId }
const choice = { id: channelId, name: 'Planning', kind: 'webhook' } as const
const date = '2026-12-23T08:00:00Z'
const current = {
  ...choice,
  spaceId,
  endpointHost: 'example.org',
  signingConfigured: true,
  enabled: true,
  revision: 1,
  createdAt: date,
  updatedAt: date,
}
const created = { channel: current, webhookSecret: 'issued-once' }
const rotated = {
  channel: { ...current, revision: 2 },
  webhookSecret: 'issued-again',
}
const input = {
  name: choice.name,
  kind: choice.kind,
  endpointUrl: 'https://example.org/messages',
}
const update = { expectedRevision: 1, rotateWebhookSecret: true }

export const channelAnswers: readonly (readonly [string, unknown])[] = [
  ['listSpaceNotificationChannels', { items: [current] }],
  ['getSpaceNotificationChannel', current],
  ['createSpaceNotificationChannel', created],
  ['updateSpaceNotificationChannel', rotated],
  ['listProjectNotificationChannels', { items: [choice] }],
]

export function channelRequest(
  id: string,
  body: Record<string, unknown> | undefined,
) {
  switch (id) {
    case 'createSpaceNotificationChannel':
      expect(body).toStrictEqual(input)
      return []
    case 'updateSpaceNotificationChannel':
      expect(body).toStrictEqual(update)
      return []
    case 'deleteSpaceNotificationChannel':
      expect(body).toBeUndefined()
      return [['revision', '2']]
    default:
      return undefined
  }
}
export async function callChannels(token: Token, signal: Cancellation) {
  const api = connectSpaceChannels(token, bytes)
  expect(
    await api.listSpaceNotificationChannels(spaceId, signal),
  ).toStrictEqual([current])
  expect(await api.getSpaceNotificationChannel(target, signal)).toStrictEqual(
    current,
  )
  expect(
    await api.createSpaceNotificationChannel(spaceId, input),
  ).toStrictEqual(created)
  expect(
    await api.updateSpaceNotificationChannel(target, update),
  ).toStrictEqual(rotated)
  expect(
    await connectAutomation(token).listProjectNotificationChannels(
      'apollo',
      signal,
    ),
  ).toStrictEqual([choice])
  await api.deleteSpaceNotificationChannel(target, 2)
}

const api = connectSpaceChannels(() => 'csrf', bytes)
const { signal } = new AbortController()
it('accepts only requested channel metadata, distinct choices and closed answers', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const patch of [
    { endpointUrl: input.endpointUrl },
    { webhookSecret: 'secret' },
    { signingSecret: 'secret' },
    { id: 'other' },
    { revision: 0 },
    { kind: 'other' },
    { enabled: 1 },
    { createdAt: 'today' },
    { signingConfigured: 'yes' },
    { spaceId: 'another' },
    { endpointHost: 'example.org/path' },
  ]) {
    send.mockResolvedValueOnce(Response.json({ ...current, ...patch }))
    await expect(
      api.getSpaceNotificationChannel(target, signal),
    ).rejects.toThrow()
  }
  send.mockResolvedValueOnce(Response.json({ items: [current, current] }))
  await expect(
    api.listSpaceNotificationChannels(spaceId, signal),
  ).rejects.toThrow()
  const project = connectAutomation(() => 'csrf')
  send.mockResolvedValueOnce(Response.json({ items: [current], extra: true }))
  await expect(
    api.listSpaceNotificationChannels(spaceId, signal),
  ).rejects.toThrow()
  send.mockResolvedValueOnce(Response.json({ items: [choice], extra: true }))
  await expect(
    project.listProjectNotificationChannels('apollo', signal),
  ).rejects.toThrow()
  for (const items of [
    [current],
    [choice, choice],
    [{ ...choice, kind: 'other' }],
    [{ ...choice, id: 'other' }],
  ]) {
    send.mockResolvedValueOnce(Response.json({ items }))
    await expect(
      project.listProjectNotificationChannels('apollo', signal),
    ).rejects.toThrow()
  }
  send.mockResolvedValueOnce(
    Response.json({ ...created, extra: true }, { status: 201 }),
  )
  await expect(
    api.createSpaceNotificationChannel(spaceId, input),
  ).rejects.toThrow('CHANNEL_RESPONSE')
  send.mockResolvedValueOnce(Response.json(rotated))
  await expect(
    api.updateSpaceNotificationChannel(target, {
      expectedRevision: 1,
      name: 'New',
    }),
  ).rejects.toThrow('CHANNEL_RESPONSE')
})

it('checks write-only fields and revisions before sending, and never retries a conflict', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const patch of [
    { signingSecret: 'no' },
    { endpointUrl: 'https://example.org/a\\b' },
    { endpointUrl: 'https://127.0.0.1/a' },
    { endpointUrl: 'https://local/a' },
    { endpointUrl: 'http://example.org' },
    { endpointUrl: 'https://example.org/path?token=x' },
    { endpointUrl: 'https://example.org/' + '云'.repeat(680) },
    { name: ' ' },
    { extra: true },
  ])
    await expect(
      api.createSpaceNotificationChannel(spaceId, { ...input, ...patch }),
    ).rejects.toThrow('TRANSPORT_BODY')
  for (const patch of [
    { expectedRevision: 0 },
    { signingSecret: 'not\nvalid' },
    { signingSecret: '云'.repeat(171) },
    { kind: 'webhook' },
    { endpointUrl: 'https://example.org#fragment' },
  ])
    await expect(
      api.updateSpaceNotificationChannel(target, {
        expectedRevision: 1,
        ...patch,
      }),
    ).rejects.toThrow('TRANSPORT_BODY')
  await expect(api.deleteSpaceNotificationChannel(target, 0)).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
  send.mockResolvedValueOnce(
    Response.json(
      { code: 'stale_revision', message: 'detail' },
      { status: 409 },
    ),
  )
  await expect(
    api.deleteSpaceNotificationChannel(target, 1),
  ).rejects.toMatchObject({ recovery: 'diff' })
  expect(send).toHaveBeenCalledTimes(1)
})
