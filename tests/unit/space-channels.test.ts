import { HttpError } from '@aster/transport'
import { expect, it } from 'vitest'
import { channelRefusal } from '../../apps/web/src/server/channels'
import type { Channel } from '../../domains/spaces/src/channels/api'
import {
  channelDraft,
  channelProblem,
  channelRequest,
  confirmedRequest,
  mergeChannel,
} from '../../domains/spaces/src/channels/form'

const webhook: Channel = {
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90',
  spaceId: 'design',
  revision: 7,
  name: 'Releases',
  kind: 'webhook',
  signingConfigured: true,
  enabled: true,
  endpointHost: 'notify.example',
  createdAt: '2026-06-01T07:00:00Z',
  updatedAt: '2026-06-10T07:00:00Z',
}
const feishu = { ...webhook, kind: 'feishu_bot' as const }
const endpoint = 'https://notify.example/abc'

it('creates both kinds without sending a revision or a user secret for generic webhooks', () => {
  const draft = {
    ...channelDraft(),
    name: ' Releases ',
    endpoint,
    enabled: false,
  }
  const common = { name: 'Releases', endpointUrl: endpoint, enabled: false }
  expect(channelRequest(draft)).toStrictEqual({
    kind: 'create',
    body: { ...common, kind: 'webhook' },
  })
  expect(
    channelRequest({ ...draft, kind: 'feishu_bot', secret: ' keeps spaces ' }),
  ).toStrictEqual({
    kind: 'create',
    body: { ...common, kind: 'feishu_bot', signingSecret: ' keeps spaces ' },
  })
})

it('leaves the stored endpoint and signing secret untouched unless explicitly changed', () => {
  const draft = channelDraft(feishu)
  expect(draft.endpoint).toBe('')
  expect(draft.secret).toBe('')
  expect(channelProblem(draft)).toBeUndefined()
  const update = { kind: 'update', id: feishu.id }
  expect(channelRequest(draft)).toStrictEqual({
    ...update,
    body: { expectedRevision: 7 },
  })
  expect(
    channelRequest({ ...draft, name: 'Announcements', enabled: false }),
  ).toStrictEqual({
    ...update,
    body: { expectedRevision: 7, name: 'Announcements', enabled: false },
  })
  expect(channelRequest({ ...draft, clearSigning: true })).toStrictEqual({
    ...update,
    body: { expectedRevision: 7, signingSecret: '' },
  })
  expect(channelRequest({ ...draft, endpoint, secret: 'new' })).toStrictEqual({
    ...update,
    body: { expectedRevision: 7, endpointUrl: endpoint, signingSecret: 'new' },
  })
})

it('checks Unicode names and the separate UTF-8 byte limits before submission', () => {
  const valid = { ...channelDraft(), name: '🌟'.repeat(120), endpoint }
  expect(channelProblem(valid)).toBeUndefined()
  expect(channelProblem({ ...valid, name: '   ' })).toBe('name')
  expect(channelProblem({ ...valid, name: valid.name + 'a' })).toBe('name')
  for (const value of [
    '',
    'http://notify.example',
    'https://notify.example:80',
    endpoint + '?arg=x',
    endpoint + '#here',
  ])
    expect(channelProblem({ ...valid, endpoint: value })).toBe('endpoint')
  const longest = endpoint + 'a'.repeat(2048 - endpoint.length)
  expect(channelProblem({ ...valid, endpoint: longest })).toBeUndefined()
  expect(channelProblem({ ...valid, endpoint: longest + 'x' })).toBe('endpoint')
  const bot = { ...channelDraft(feishu), secret: '🌟'.repeat(128) }
  expect(channelProblem(bot)).toBeUndefined()
  expect(channelProblem({ ...bot, secret: bot.secret + 'x' })).toBe('secret')
})

it('accepts HTTPS DNS names and rejects malformed host names, paths and Feishu secrets', () => {
  const draft = channelDraft(feishu)
  expect(
    channelProblem({
      ...draft,
      endpoint: 'https://updates-1.notify.example:443/发送/%2F',
    }),
  ).toBeUndefined()
  for (const host of [
    'localhost',
    '127.0.0.1',
    '[::1]',
    'bot_1.example',
    '通知.example',
    'a..example',
    '-a.example',
    'a-.example',
    'a.example.',
    'a'.repeat(64) + '.example',
    'user@notify.example',
    'a.'.repeat(126) + 'example',
  ]) {
    expect(
      channelProblem({ ...draft, endpoint: 'https://' + host + '/send' }),
    ).toBe('endpoint')
  }
  for (const tail of ['\\here', '/%oops', '/\0', '/a\nb'])
    expect(channelProblem({ ...draft, endpoint: endpoint + tail })).toBe(
      'endpoint',
    )
  for (const secret of ['a\rb', 'a\nb', 'a\0b', '\ud800'])
    expect(channelProblem({ ...draft, secret })).toBe('secret')
})

it('uses the latest revision without undoing concurrent changes or dropping typed credentials', () => {
  const draft = {
    ...channelDraft(feishu),
    name: 'Our name',
    endpoint,
    secret: 'new',
  }
  const latest = {
    ...feishu,
    revision: 9,
    name: 'Their name',
    enabled: false,
    endpointHost: 'new.example',
  }
  const review = mergeChannel(draft, latest)
  expect(review.source).toStrictEqual(latest)
  expect(review.enabled).toBe(false)
  expect(channelRequest(review)).toStrictEqual({
    kind: 'update',
    id: feishu.id,
    body: {
      expectedRevision: 9,
      name: draft.name,
      endpointUrl: endpoint,
      signingSecret: 'new',
    },
  })
})

it('binds each confirmation to the channel and revision shown', () => {
  expect(confirmedRequest('rotate', webhook)).toStrictEqual({
    kind: 'update',
    id: webhook.id,
    body: { expectedRevision: 7, rotateWebhookSecret: true },
  })
  expect(
    confirmedRequest('delete', { ...webhook, revision: 12 }),
  ).toStrictEqual({
    kind: 'delete',
    id: webhook.id,
    revision: 12,
  })
})

it('separates actionable refusal codes from unknown errors and network failures', () => {
  const refusal = (status: number, code: string) =>
    channelRefusal(new HttpError(status, code, null))
  expect(refusal(409, 'stale_revision')).toBe('stale')
  expect(refusal(409, 'unknown')).toBe('failed')
  expect(refusal(400, 'invalid_notification_channel_endpoint')).toBe('endpoint')
  expect(refusal(400, 'invalid_notification_channel')).toBe('invalid')
  expect(refusal(403, 'space_admin_required')).toBe('forbidden')
  expect(refusal(404, 'notification_channel_not_found')).toBe('gone')
  expect(refusal(503, 'notification_channel_signing_unavailable')).toBe(
    'signing',
  )
  expect(refusal(503, 'notification_channel_link_unavailable')).toBe('link')
  expect(channelRefusal(new TypeError())).toBe('failed')
})
