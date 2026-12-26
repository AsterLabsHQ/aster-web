import { connectSecurity } from '@aster/transport/security'
import { afterEach, expect, it, vi } from 'vitest'
import { openSecurity } from '../../apps/web/src/server/security'
import { signInServices } from '../../domains/identity/src/data/security'
import { providerFailure } from '../../domains/identity/src/security/callback'
import {
  deviceName,
  passwordSession,
} from '../../domains/identity/src/security/texts'
import { speak } from '../../packages/i18n/src/catalog'
import { loadTexts, type Locale } from '../../packages/i18n/src/index'
import type { Variables as Identity } from '../../packages/i18n/src/texts/identity'
import type {
  Message,
  Variables,
} from '../../packages/i18n/src/texts/identity-settings'
import type { Variables as Shared } from '../../packages/i18n/src/texts/shared'

const id = '01981f3e-0000-7d3a-9c41-000000000011'
const connectionId = '01981f3e-0000-7d3a-9c41-000000000012'
const signedInAt = '2026-12-20T11:00:00Z'
const expiresAt = '2026-12-20T19:00:00Z'
const session = { id, method: 'password', signedInAt, expiresAt, current: true }
const service = { connectionId, connectionName: 'North', linkedAt: signedInAt }
const methods = {
  password: false,
  tenantName: 'Studio',
  connections: [{ id: connectionId, name: 'North' }],
}
const signal = new AbortController().signal
const token = () => 'live'
const api = connectSecurity(token)

afterEach(() => {
  vi.unstubAllGlobals()
})

it('reads open session, service and connection objects without exposing extra data', async () => {
  const later = { ...session, method: 'another_method' }
  const send = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ items: [{ ...later, extra: true }] }),
    )
    .mockResolvedValueOnce(Response.json({ ...methods, extra: 3 }))
    .mockResolvedValueOnce(
      Response.json({ items: [{ ...service, extra: 'x' }] }),
    )
  vi.stubGlobal('fetch', send)
  expect(await api.listOwnSessions(signal)).toEqual([later])
  expect(await api.getSignInMethods(signal)).toEqual(methods)
  expect(await api.listOwnIdentityLinks(signal)).toEqual([service])
  const stopped = new AbortController()
  stopped.abort()
  await expect(api.listOwnSessions(stopped.signal)).rejects.toThrow()
  expect(send).toHaveBeenCalledTimes(3)
})

it('rejects ambiguous session flags, invalid dates, identifiers and password policy', async () => {
  for (const patch of [
    { id: 'device' },
    { current: 'true' },
    { expiresAt: 'yesterday' },
    { signedInAt: '' },
  ]) {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ items: [{ ...session, ...patch }] })),
    )
    await expect(api.listOwnSessions(signal)).rejects.toThrow()
  }
  vi.stubGlobal('fetch', () =>
    Promise.resolve(Response.json({ ...methods, password: 1 })),
  )
  await expect(api.getSignInMethods(signal)).rejects.toThrow()
  vi.stubGlobal('fetch', () =>
    Promise.resolve(
      Response.json({ items: [{ ...service, connectionId: 'service' }] }),
    ),
  )
  await expect(api.listOwnIdentityLinks(signal)).rejects.toThrow()
})

it('sends a closed link request and bodyless sign-outs and removal with the current token', async () => {
  const requests: unknown[] = []
  const start = { url: 'https://login.example.org/start?next=1', expiresAt }
  vi.stubGlobal('fetch', (url: string, options: RequestInit) => {
    const headers = new Headers(options.headers)
    requests.push([
      options.method,
      url,
      headers.get('X-CSRF-Token'),
      headers.get('Idempotency-Key'),
      options.body,
    ])
    return Promise.resolve(
      options.body === null
        ? new Response(null, { status: 204 })
        : Response.json(start),
    )
  })
  await api.endOwnSession(id)
  await api.endOtherOwnSessions()
  expect(await api.startOwnIdentityLink({ connectionId })).toEqual(start)
  await api.removeOwnIdentityLink(connectionId)
  const extra = { connectionId, redirect: '/another' }
  await expect(api.startOwnIdentityLink(extra)).rejects.toThrow(
    'TRANSPORT_BODY',
  )
  await expect(api.endOwnSession('invalid')).rejects.toThrow()
  await expect(api.removeOwnIdentityLink('invalid')).rejects.toThrow()
  await expect(
    connectSecurity(() => undefined).endOtherOwnSessions(),
  ).rejects.toThrow('TRANSPORT_CSRF')
  expect(requests).toEqual([
    ['DELETE', '/open/v1/me/sessions/' + id, 'live', null, null],
    ['POST', '/open/v1/me/sessions:end-others', 'live', null, null],
    [
      'POST',
      '/open/v1/me/identity-links',
      'live',
      null,
      JSON.stringify({ connectionId }),
    ],
    [
      'DELETE',
      '/open/v1/me/identity-links/' + connectionId,
      'live',
      null,
      null,
    ],
  ])
})

it('rejects unsafe or relative addresses before navigating', async () => {
  for (const url of [
    'javascript:alert(1)',
    '//login.example.org',
    'http://login.example.org',
    'https://user@login.example.org',
    'https:///login.example.org',
  ]) {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ url, expiresAt })),
    )
    await expect(api.startOwnIdentityLink({ connectionId })).rejects.toThrow()
  }
})

it('treats only the precise already-ended response as success and respects the last method', async () => {
  const checkRights = vi.fn(() => Promise.resolve())
  const security = openSecurity({
    guard: (answer) => answer,
    token,
    checkRights,
  })
  const refuse = (code: string, status = 409) =>
    Response.json({ code, message: '' }, { status })
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(refuse('member_session_not_found', 404))
      .mockResolvedValueOnce(refuse('other', 404))
      .mockResolvedValueOnce(refuse('current_member_session'))
      .mockResolvedValueOnce(refuse('identity_provider_unavailable'))
      .mockResolvedValueOnce(refuse('last_sign_in_method'))
      .mockResolvedValueOnce(new Response(null, { status: 204 })),
  )
  expect(await security.end(id)).toBeUndefined()
  expect(await security.end(id)).toBe('failed')
  expect(await security.end(id)).toBe('current')
  expect(await security.start(connectionId)).toBe('unavailable')
  expect(await security.disconnect(connectionId)).toBe('last')
  expect(checkRights).not.toHaveBeenCalled()
  expect(await security.disconnect(connectionId)).toBeUndefined()
  expect(checkRights).toHaveBeenCalledTimes(1)
})

it('keeps connected services when the organization no longer offers them', () => {
  expect(
    signInServices({
      available: [...methods.connections, { id: 'another', name: 'New' }],
      linked: [
        service,
        { ...service, connectionId: id, connectionName: 'Old' },
      ],
    }),
  ).toEqual([
    { id: connectionId, name: 'North', linkedAt: signedInAt, active: true },
    { id, name: 'Old', linkedAt: signedInAt, active: false },
    { id: 'another', name: 'New', linkedAt: undefined, active: true },
  ])
})

async function messages(locale: Locale) {
  const texts = await loadTexts(locale, () => Error('offline'))
  await Promise.all(
    Array.from(texts.later.values(), (read) => read()?.arriving),
  )
  return speak<Message, Shared & Identity & Variables>(texts.instance.t)
}

it('names devices by the supplied sign-in information and trusts only proven password methods', async () => {
  const t = await messages('en')
  expect(deviceName(t, session, '10:00', '18:00')).toEqual({
    name: 'This device',
    meta: 'Password',
    detail: 'Signed in 10:00 · Expires 18:00',
  })
  const other = { ...session, current: false, method: 'future_service' }
  expect(deviceName(t, other, '11:00', '19:00')).toEqual({
    name: 'Signed in 11:00',
    meta: undefined,
    detail: 'Expires 19:00',
  })
  const zh = await messages('zh-CN')
  const setup = { ...session, method: 'password_setup' }
  expect(deviceName(zh, setup, '10:00', '18:00').meta).toBe('设置密码后登录')
  expect(passwordSession(setup)).toBe(true)
  expect(passwordSession(session)).toBe(true)
  expect(passwordSession({ ...session, current: false })).toBe(false)
  expect(passwordSession({ ...session, method: 'future_service' })).toBe(false)
})

it('explains provider failures without echoing arbitrary callback text', async () => {
  const t = await messages('en')
  expect(providerFailure(t, 'identity_already_linked')).toBe(
    'This account is already connected.',
  )
  expect(providerFailure(t, 'stale_identity_connection')).toContain('changed')
  expect(providerFailure(t, 'untrusted-input')).toBe(t('recordFailed'))
})
