import { parseSearch } from '@aster/platform/browser'
import { afterEach, expect, it, vi } from 'vitest'
import { bootstrap } from '../../apps/web/src/composition'
import { pageAt } from '../../apps/web/src/pages'
import {
  AssetLoadFailure,
  errorMessage,
  invitationToken,
  reportError,
  providerReturn,
  validateDrawer,
  validateEmpty,
  validateView,
  validAddress,
  validPlace,
} from '../../apps/web/src/policy'
import { recordId } from '../browser/records'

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
  const valid = {
    pathname: '/s/a/p/b/v/c',
    search: '?record=' + recordId,
    hash: '',
  }
  expect(validAddress(valid)).toBe(true)
  const list = { ...valid, pathname: '/s/a/p/b/m/c' }
  expect(validAddress(list)).toBe(true)
  expect(validAddress({ ...list, search: '?section=types' })).toBe(false)
  expect(validAddress({ ...list, search: '?record=001' })).toBe(false)
  expect(validAddress({ ...valid, pathname: '/' })).toBe(false)
  expect(validAddress({ ...valid, hash: '#draft' })).toBe(false)
  expect(validAddress({ ...valid, search: '?ticket=x' })).toBe(false)
  const settings = { ...valid, pathname: '/s/a/p/b/settings' }
  expect(validAddress({ ...settings, search: '?section=types' })).toBe(true)
  expect(validAddress(settings)).toBe(false)
})

it('accepts a single provider result only at the root and limits settings links', () => {
  const url = { pathname: '/', search: '?connection=link', hash: '' }
  expect(providerReturn(url)).toEqual({ error: undefined })
  expect(
    providerReturn({ ...url, search: '?signInError=identity_provider_failed' }),
  ).toEqual({ error: 'identity_provider_failed' })
  for (const search of [
    '?connection=test',
    '?connection=link&next=x',
    '?signInError=bad&signInError=bad',
    '?signInError=bad&connection=link',
    '?signInError=',
    '?signInError=https%3A%2F%2Fprivate.example',
  ])
    expect(providerReturn({ ...url, search })).toBeUndefined()
  expect(providerReturn({ ...url, pathname: '/inbox' })).toBeUndefined()
  expect(providerReturn({ ...url, hash: '#token' })).toBeUndefined()
  const settings = {
    ...url,
    pathname: '/settings',
    search: '?section=security',
  }
  expect(validAddress(settings)).toBe(true)
  expect(
    validAddress({ ...settings, search: '?section=security&ticket=abc' }),
  ).toBe(false)
  expect(validAddress({ ...settings, search: '?section=x&section=x' })).toBe(
    false,
  )
})

it('keeps quick filter IDs on a view and the All override on a module only', () => {
  const view = { pathname: '/s/a/p/b/v/c', hash: '' }
  const list = { ...view, pathname: '/s/a/p/b/m/story' }
  const search = '?quickFilterIds=1%2Cdoing.now&record=' + recordId
  expect(validAddress({ ...view, search })).toBe(true)
  expect(validateView(parseSearch(search))).toEqual({
    quickFilterIds: '1,doing.now',
    record: recordId,
  })
  expect(validAddress({ ...list, search })).toBe(false)
  expect(validAddress({ ...list, search: '?all=1' })).toBe(true)
  expect(validAddress({ ...list, search: '?all=0' })).toBe(false)
  expect(validAddress({ ...view, search: '?all=1' })).toBe(false)
  for (const value of [
    '',
    'a,a',
    'x,,y',
    '..',
    'a%2Fb',
    'a&quickFilterIds=b',
    'a,b,c,d,e,f,g,h,i,j,k',
  ])
    expect(validAddress({ ...view, search: '?quickFilterIds=' + value })).toBe(
      false,
    )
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
  expect(validateDrawer(parseSearch('?record=' + recordId))).toEqual({
    record: recordId,
  })
  expect(validateEmpty(parseSearch(''))).toEqual({})
  for (const raw of [
    '?record=001',
    `?record=${recordId}&record=${recordId}`,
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
  expect(validPlace({ spaceId: 'a', projectId: 'b', moduleId: 'c' })).toBe(true)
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
