import { HttpError } from '@aster/transport'
import { expect, it, vi } from 'vitest'
import { pageAt } from '../../apps/web/src/pages'
import { validAddress } from '../../apps/web/src/policy'
import { organizationCalls } from '../../apps/web/src/server/organization'
import { applicationRefusal } from '../../apps/web/src/server/application-refusal'

it('keeps organization sections on the account page and private form data out of links', () => {
  expect(pageAt('/organization').rail).toEqual({ entry: 'account' })
  const address = { pathname: '/organization', hash: '' }
  for (const search of [
    '',
    '?section=applications',
    '?section=planning-teams',
    '?section=work-calendar',
    '?section=member-hours',
    '?section=invitations',
  ])
    expect(validAddress({ ...address, search })).toBe(true)
  for (const search of [
    '?section=applications&section=planning-teams',
    '?clientSecret=secret',
    '?section=applications&draft=1',
    '?section=invitations&targets=private',
    '?section=member-hours&memberId=maya',
    '?section=work-calendar&draft=1',
    '?section=../',
  ])
    expect(validAddress({ ...address, search })).toBe(false)
  expect(validAddress({ ...address, search: '', hash: '#secret' })).toBe(false)
})

it('masks revoked access while renewing the session and keeps a project refusal local', async () => {
  const hide = vi.fn()
  const checkRights = vi.fn(() => Promise.resolve())
  const { read, write } = organizationCalls(
    { checkRights, guard: (request) => request, token: () => 'session' },
    hide,
    applicationRefusal,
  )
  const denied = (code: string) =>
    Promise.reject(new HttpError(403, code, null))
  await expect(write(denied('project_admin_required'))).resolves.toBe(
    'projectAdmin',
  )
  expect(checkRights).not.toHaveBeenCalled()
  expect(hide).not.toHaveBeenCalled()
  await expect(read(denied('tenant_admin_required'))).resolves.toBeNull()
  expect(checkRights).toHaveBeenCalledOnce()
  await expect(write(denied('tenant_admin_required'))).resolves.toBe(
    'forbidden',
  )
  expect(hide).toHaveBeenCalledOnce()
  expect(checkRights).toHaveBeenCalledOnce()
  await expect(read(Promise.reject(new Error('offline')))).rejects.toThrow(
    'offline',
  )
  await expect(write(Promise.reject(new Error('offline')))).resolves.toBe(
    'failed',
  )
})
