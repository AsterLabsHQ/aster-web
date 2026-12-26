import { parseSearch } from '@aster/platform/browser'
import { afterEach, expect, it, vi } from 'vitest'
import { bootstrap } from '../../apps/web/src/composition'
import { pageAt } from '../../apps/web/src/pages'
import {
  AssetLoadFailure,
  errorMessage,
  invitationToken,
  reportError,
  validateDrawer,
  validateEmpty,
  validAddress,
  validPlace,
} from '../../apps/web/src/policy'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('gives My work its own organization page without shareable list settings', () => {
  const mine = pageAt('/my-work')
  expect(mine.rail).toEqual({ entry: 'myWork' })
  expect(mine.Page).not.toBe(pageAt('/inbox').Page)
  const address = { pathname: '/my-work', search: '', hash: '' }
  expect(validAddress(address)).toBe(true)
  expect(validAddress({ ...address, search: '?cursor=next' })).toBe(false)
})

it('limits the initial URL to the route-specific allowlist', () => {
  const valid = { pathname: '/s/a/p/b/v/c', search: '?record=001', hash: '' }
  expect(validAddress(valid)).toBe(true)
  expect(validAddress({ ...valid, pathname: '/' })).toBe(false)
  expect(validAddress({ ...valid, hash: '#draft' })).toBe(false)
  expect(validAddress({ ...valid, search: '?ticket=x' })).toBe(false)
  const settings = { ...valid, pathname: '/s/a/p/b/settings' }
  expect(validAddress({ ...settings, search: '?section=types' })).toBe(true)
  expect(validAddress(settings)).toBe(false)
})

it('reads the token only from an exact invitation link', () => {
  const link = { pathname: '/', search: '', hash: '#password-setup=a%2Fb%2B1' }
  expect(invitationToken(link)).toBe('a/b+1')
  for (const other of [
    { pathname: '/s/a/p/b/v/c' },
    { search: '?record=1' },
    { hash: '' },
    { hash: '#password-setup=' },
    { hash: '#other=a' },
    { hash: '#password-setup=a&password-setup=b' },
    { hash: '#password-setup=a&next=b' },
  ])
    expect(invitationToken({ ...link, ...other })).toBeUndefined()
})

it('accepts only opaque drawer keys and valid route identifiers', () => {
  expect(validateDrawer(parseSearch('?record=001'))).toEqual({ record: '001' })
  expect(validateEmpty(parseSearch(''))).toEqual({})
  for (const raw of [
    '?record=a&record=b',
    '?record=',
    '?ticket=x',
    '?record=%2Fsecret',
    '?__proto__=x',
  ]) {
    expect(() => validateDrawer(parseSearch(raw))).toThrow()
  }
  expect(validPlace({})).toBe(true)
  expect(validPlace({ spaceId: 'a' })).toBe(true)
  expect(validPlace({ spaceId: 'a', projectId: 'b', viewId: 'c' })).toBe(true)
  expect(validPlace({ spaceId: 'a', projectId: 'b.v2' })).toBe(true)
  expect(validPlace({ spaceId: 'a', projectId: '..' })).toBe(false)
})

it('strips unknown server fields and refuses invalid or missing configuration', async () => {
  const config = { deployment: 'cloud', locale: 'zh-CN' }
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json({ ...config, extra: 1 }))
    .mockResolvedValueOnce(Response.json({ ...config, locale: 'invalid' }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
  vi.stubGlobal('fetch', send)
  const app = await bootstrap()
  expect(app.config).toEqual(config)
  expect(app.session.read().state).toBe('unknown')
  expect(send).toHaveBeenCalledWith(
    '/runtime-config.json',
    expect.objectContaining({ cache: 'no-store', credentials: 'omit' }),
  )
  expect((await bootstrap()).config).toEqual(config)
  await expect(bootstrap()).rejects.toThrow()
  await expect(bootstrap()).rejects.toThrow('CONFIG_MISSING')
})

it('reports only bounded codes, omitting error messages and URLs', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  reportError(new Error('private'))
  expect(log.mock.calls).toEqual([[{ code: 'failure' }]])
  expect(errorMessage(new AssetLoadFailure())).toBe('loadFailure')
})
