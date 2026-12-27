import { expect, it, vi } from 'vitest'
import { applicationRefusal } from '../../apps/web/src/server/application-refusal'
import type {
  Application,
  ApplicationsApi,
  Grant,
  Installation,
} from '../../domains/organization/src/applications/data/api'
import {
  granted,
  grantInput,
  installed,
  installFrom,
  listing,
  planFor,
  revoked,
  sameAccess,
  type Draft,
} from '../../domains/organization/src/applications/data/model'

const draft: Draft = {
  source: 'new',
  name: '  Rule runner  ',
  identifier: 'unused',
  scopes: ['work_items:read', 'work_items:write', 'events:read'],
}
const app: Application = {
  id: 'registered',
  name: 'Rule runner',
  scopes: draft.scopes,
}
const installation: Installation = {
  id: 'live',
  applicationId: app.id,
  name: app.name,
  authorizedScopes: app.scopes,
}

function plan(draft: Draft, registered?: Application) {
  const request = planFor(draft, registered)
  if (typeof request === 'string') throw Error(request)
  return request
}

it('uses the trimmed name for a new application and only the identifier for a shared one', () => {
  expect(plan(draft)).toEqual({
    kind: 'register',
    name: app.name,
    scopes: draft.scopes,
  })
  expect(
    plan({ ...draft, source: 'shared', identifier: ' team.shared-1 ' }),
  ).toEqual({
    kind: 'install',
    applicationId: 'team.shared-1',
    scopes: draft.scopes,
  })
  expect(planFor({ ...draft, name: '  ' })).toBe('name')
  expect(planFor({ ...draft, name: '🌟'.repeat(121) })).toBe('name')
  expect(plan({ ...draft, name: '🌟'.repeat(120) }).kind).toBe('register')
  expect(planFor({ ...draft, source: 'shared', identifier: 'a/b' })).toBe(
    'identifier',
  )
  expect(
    planFor({ ...draft, source: 'shared', identifier: 'x'.repeat(129) }),
  ).toBe('identifier')
  expect(planFor({ ...draft, scopes: [] })).toBe('scopes')
})

it('continues after the second call fails without registering twice, even after changing the approved scopes', async () => {
  const create = vi.fn<ApplicationsApi['create']>().mockResolvedValue(app)
  const install = vi
    .fn<ApplicationsApi['install']>()
    .mockResolvedValueOnce('failed')
    .mockResolvedValueOnce('installed')
  const remember = vi.fn<(value: Application) => void>()
  const api = { create, install }
  expect(await installFrom(api, plan(draft), remember, () => true)).toBe(
    'failed',
  )
  expect(remember).toHaveBeenCalledWith(app)
  expect(remember).toHaveBeenCalledBefore(install)
  const next = plan(
    { ...draft, scopes: ['work_items:read'] },
    remember.mock.calls[0]?.[0],
  )
  expect(await installFrom(api, next, remember, () => true)).toBe('installed')
  expect(create.mock.calls).toEqual([
    [{ name: app.name, scopes: draft.scopes }],
  ])
  expect(install.mock.calls).toEqual([
    [{ applicationId: app.id, scopes: draft.scopes }],
    [{ applicationId: app.id, scopes: ['work_items:read'] }],
  ])
})

it('stops after refused registration or leaving the page, and skips registration for a shared app', async () => {
  const create = vi
    .fn<ApplicationsApi['create']>()
    .mockResolvedValueOnce('name')
    .mockResolvedValueOnce(app)
  const install = vi
    .fn<ApplicationsApi['install']>()
    .mockResolvedValue('missing')
  const remember = vi.fn()
  const api = { create, install }
  expect(await installFrom(api, plan(draft), remember, () => true)).toBe('name')
  expect(await installFrom(api, plan(draft), remember, () => false)).toBe(
    'failed',
  )
  expect(install).not.toHaveBeenCalled()
  const shared = plan({
    ...draft,
    source: 'shared',
    identifier: 'someone.else',
  })
  expect(await installFrom(api, shared, remember, () => true)).toBe('missing')
  expect(create).toHaveBeenCalledTimes(2)
  expect(install.mock.calls).toEqual([
    [{ applicationId: 'someone.else', scopes: draft.scopes }],
  ])
  expect(remember).not.toHaveBeenCalled()
})

it('offers unfinished registrations separately and keeps revoked applications read-only', () => {
  const other = { ...app, id: 'other' }
  const old = {
    ...installation,
    id: 'old',
    applicationId: other.id,
    revokedAt: '2026-06-01T00:00:00Z',
  }
  const shared = { ...installation, id: 'shared', applicationId: 'another' }
  const first = listing([app, other], [old, shared])
  expect(first).toEqual({ waiting: [app], active: [shared], revoked: [old] })
  const added = installed(first, installation)
  expect(added).toEqual({
    waiting: [],
    active: [shared, installation],
    revoked: [old],
  })
  expect(revoked(added, installation.id)).toEqual({
    waiting: [],
    active: [shared],
    revoked: [old, installation],
  })
  expect(first.waiting).toEqual([app])
})

it('sends assignment only for editors and leaves the other project grants alone', () => {
  expect(grantInput('viewer', true)).toEqual({ role: 'viewer' })
  expect(grantInput('editor', false)).toEqual({
    role: 'editor',
    automationAssign: false,
  })
  const edit: Grant = { projectId: 'one', ...grantInput('editor', true) }
  const view: Grant = { projectId: 'one', role: 'viewer' }
  const other: Grant = { projectId: 'two', role: 'viewer' }
  const initial = [other, view]
  expect(granted(initial, 'one', edit)).toEqual([other, edit])
  expect(granted(initial, 'one')).toEqual([other])
  expect(initial).toEqual([other, view])
  expect(sameAccess(view, { ...view, automationAssign: false })).toBe(true)
  expect(sameAccess(edit, { ...edit, automationAssign: false })).toBe(false)
  expect(sameAccess(edit, view)).toBe(false)
  expect(sameAccess(edit, undefined)).toBe(false)
  expect(sameAccess(undefined, view)).toBe(false)
})

it('distinguishes project authority, organization authority, lost installations and invalid approvals', () => {
  expect(applicationRefusal(403, 'project_admin_required')).toBe('projectAdmin')
  expect(applicationRefusal(403, 'project_read_only')).toBe('projectAdmin')
  expect(applicationRefusal(404, 'project_not_found')).toBe('projectGone')
  expect(applicationRefusal(403, 'tenant_admin_required')).toBe('forbidden')
  expect(applicationRefusal(404, 'application_not_found')).toBe('missing')
  expect(applicationRefusal(404, 'application_installation_not_found')).toBe(
    'gone',
  )
  expect(applicationRefusal(409, 'application_already_installed')).toBe(
    'installed',
  )
  expect(applicationRefusal(400, 'invalid_identifier')).toBe('identifier')
  expect(applicationRefusal(400, 'invalid_application_scopes')).toBe('scopes')
  expect(applicationRefusal(400, 'invalid_application_name')).toBe('name')
  expect(applicationRefusal(400, 'invalid_application_project_role')).toBe(
    'role',
  )
  expect(applicationRefusal(400, 'invalid_automation_assignment_grant')).toBe(
    'role',
  )
  expect(applicationRefusal(500, 'application_already_installed')).toBe(
    'failed',
  )
  expect(applicationRefusal(403, 'unrecognized')).toBe('failed')
})
