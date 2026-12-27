import { expect, it, vi } from 'vitest'
import type { Cancellation, Token } from '@aster/transport'
import { connectAccess } from '@aster/transport/members'
import { connectSettings } from '@aster/transport/settings'

const space = {
  id: 'ask1',
  applicantMemberId: 'maya',
  applicantName: 'Maya',
  reason: 'Planning',
  createdAt: '2026-12-22T16:00:00Z',
  status: 'pending',
}
const project = { ...space, requestedRole: 'editor', revision: 3 }
const approved = {
  ...project,
  grantedRole: 'viewer',
  status: 'approved',
  decidedByMemberId: 'alex',
  decidedByName: 'Alex',
  decidedAt: '2026-12-23T01:00:00Z',
  revision: 4,
}
const rejected = { ...space, status: 'rejected' }
const withdrawn = { ...project, status: 'withdrawn', revision: 4 }
const settings = {
  projectId: 'apollo',
  name: 'Apollo',
  accessRequestsEnabled: false,
}
const updated = { ...settings, accessRequestsEnabled: true }
const initial = { revision: 0, approverMemberIds: [] }
const policy = { revision: 1, approverMemberIds: ['alex'] }
const available = { projectName: 'Apollo', canRequest: true, member: false }
const pending = {
  spaceName: 'Design',
  canRequest: true,
  member: false,
  pendingRequestId: space.id,
}

export const accessAnswers: readonly (readonly [string, unknown])[] = [
  ['getProjectAccessAvailability', available],
  ['getSpaceAccessAvailability', pending],
  ['getProjectAccessRequest', project],
  ['getSpaceAccessRequestDetail', space],
  ['listProjectAccessRequests', { items: [project], nextCursor: 'next' }],
  ['listSpaceAccessRequests', { items: [space] }],
  ['submitProjectAccessRequest', project],
  ['submitSpaceAccessRequest', space],
  ['withdrawProjectAccessRequest', withdrawn],
  ['decideProjectAccessRequest', approved],
  ['decideSpaceAccessRequest', rejected],
  ['getProjectSettings', settings],
  ['updateProjectSettings', updated],
  ['getSpaceAccessPolicy', initial],
  ['replaceSpaceAccessPolicy', policy],
]
export const accessQueries = new Map([
  [
    'listProjectAccessRequests',
    [
      ['view', 'review'],
      ['status', 'pending'],
      ['limit', '20'],
      ['cursor', 'a+b'],
    ],
  ],
  [
    'listSpaceAccessRequests',
    [
      ['view', 'mine'],
      ['limit', '1'],
    ],
  ],
])

export async function callAccess(token: Token, signal: Cancellation) {
  const api = connectAccess(token)
  const config = connectSettings(token)
  expect(await api.getProjectAccessAvailability('apollo', signal)).toEqual(
    available,
  )
  expect(await api.getSpaceAccessAvailability('design', signal)).toEqual(
    pending,
  )
  expect(
    await api.getProjectAccessRequest('apollo', project.id, signal),
  ).toEqual(project)
  expect(
    await api.getSpaceAccessRequestDetail('design', space.id, signal),
  ).toEqual(space)
  expect(
    await api.listProjectAccessRequests(
      'apollo',
      { view: 'review', status: 'pending', limit: 20, cursor: 'a+b' },
      signal,
    ),
  ).toEqual({ items: [project], nextCursor: 'next' })
  expect(
    await api.listSpaceAccessRequests(
      'design',
      { view: 'mine', limit: 1 },
      signal,
    ),
  ).toEqual({ items: [space] })
  expect(
    await api.submitProjectAccessRequest(
      'apollo',
      { requestedRole: 'editor', reason: project.reason },
      'project-key',
      signal,
    ),
  ).toEqual(project)
  expect(
    await api.submitSpaceAccessRequest(
      'design',
      { reason: space.reason },
      'space-key',
      signal,
    ),
  ).toEqual(space)
  expect(
    await api.withdrawProjectAccessRequest(
      'apollo',
      project.id,
      { expectedRevision: 3 },
      signal,
    ),
  ).toEqual(withdrawn)
  expect(
    await api.decideProjectAccessRequest(
      'apollo',
      project.id,
      { decision: 'approve', grantedRole: 'viewer', expectedRevision: 3 },
      signal,
    ),
  ).toEqual(approved)
  expect(
    await api.decideSpaceAccessRequest(
      'design',
      space.id,
      { decision: 'reject' },
      signal,
    ),
  ).toEqual(rejected)
  expect(await config.readProjectSettings('apollo', signal)).toEqual(settings)
  expect(
    await config.changeProjectSettings('apollo', {
      name: settings.name,
      expectedName: settings.name,
      accessRequestsEnabled: true,
    }),
  ).toEqual(updated)
  expect(await config.readSpaceAccessPolicy('design', signal)).toEqual(initial)
  expect(
    await config.replaceSpaceAccessPolicy('design', {
      expectedRevision: 0,
      approverMemberIds: ['alex'],
    }),
  ).toEqual(policy)
}

it('rejects malformed access rows and impossible decisions', async () => {
  const api = connectAccess(() => 'csrf')
  const signal = new AbortController().signal
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  await expect(
    api.decideProjectAccessRequest('apollo', project.id, {
      decision: 'reject',
      grantedRole: 'editor',
      expectedRevision: 3,
    }),
  ).rejects.toThrow()
  await expect(
    api.submitSpaceAccessRequest('design', { reason: '  ' }, 'key'),
  ).rejects.toThrow()
  expect(fetch).not.toHaveBeenCalled()
  for (const invalid of [
    { revision: 0 },
    { status: 'superseded' },
    { extra: 1 },
    { requestedRole: 'admin' },
  ]) {
    fetch.mockResolvedValueOnce(Response.json({ ...project, ...invalid }))
    await expect(
      api.getProjectAccessRequest('apollo', project.id, signal),
    ).rejects.toThrow()
  }
})
