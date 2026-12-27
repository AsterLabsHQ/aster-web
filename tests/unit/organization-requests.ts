import { expect, it, vi } from 'vitest'
import type { Cancellation, Token } from '@aster/transport'
import { connectApplications } from '@aster/transport/applications'
import { connectPlanningTeams } from '@aster/transport/planning-teams'

export const installationId = 'worker'
export const teamId = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92'
const createdAt = '2026-12-21T11:50:00Z'
const scopes = ['work_items:read', 'events:read'] as const
const registration = { name: 'Review assistant', scopes }
const app = {
  ...registration,
  id: 'assistant',
  ownerTenantId: 'north',
  visibility: 'private',
  createdAt,
}
const install = { applicationId: app.id, scopes }
const installation = {
  id: installationId,
  applicationId: app.id,
  name: app.name,
  tenantId: 'north',
  authorizedScopes: scopes,
  credentialRevision: 1,
  createdAt,
}
const revoked = { ...installation, id: 'previous', revokedAt: createdAt }
const credential = {
  installation,
  clientId: installationId,
  clientSecret: 'one-use',
}
const rotated = {
  ...credential,
  clientSecret: 'replacement',
  installation: { ...installation, credentialRevision: 2 },
}
const project = { installationId, projectId: 'apollo' }
const access = { role: 'editor', automationAssign: true } as const
const grant = { ...project, ...access }

const department = {
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91',
  key: 'design',
  name: 'Design',
  parentKey: '',
  active: true,
  memberIds: ['maya'],
}
const directory = {
  revision: 3,
  departments: [department],
  reportingLines: [{ memberId: 'maya', managerId: 'liam' }],
}
const settings = { name: 'Design team', visibility: 'members' as const }
const summary = {
  ...settings,
  id: teamId,
  active: true,
  revision: 1,
  createdAt,
  updatedAt: createdAt,
}
const create = {
  ...settings,
  memberIds: [],
  departmentIds: [department.id],
  spaceIds: ['design'],
}
const team = { ...summary, ...create }
const replace = { ...create, active: false, revision: 1 }
const changed = { ...team, active: false, revision: 2 }

export const organizationAnswers: readonly (readonly [string, unknown])[] = [
  ['listApplications', { items: [{ ...app, extra: 'discard' }] }],
  ['createApplication', app],
  [
    'listApplicationInstallations',
    { items: [{ ...installation, clientSecret: 'discard' }, revoked] },
  ],
  ['installApplication', credential],
  ['rotateApplicationSecret', rotated],
  ['listApplicationProjectGrants', { items: [grant] }],
  ['setApplicationProjectGrant', grant],
  ['getOrganizationDirectory', { ...directory, extra: 'discard' }],
  ['listPlanningTeams', { items: [summary] }],
  ['createPlanningTeam', team],
  ['getPlanningTeam', team],
  ['updatePlanningTeam', changed],
]
const bodies = new Map<string, unknown>([
  ['createApplication', registration],
  ['installApplication', install],
  ['rotateApplicationSecret', undefined],
  ['uninstallApplication', undefined],
  ['setApplicationProjectGrant', access],
  ['removeApplicationProjectGrant', undefined],
  ['createPlanningTeam', create],
  ['updatePlanningTeam', replace],
])
export function organizationRequest(
  id: string,
  body: Record<string, unknown> | undefined,
) {
  if (!bodies.has(id)) return undefined
  expect(body, id).toStrictEqual(bodies.get(id))
  return []
}

export async function callOrganization(token: Token, signal: Cancellation) {
  const apps = connectApplications(token)
  expect(await apps.createApplication(registration)).toStrictEqual(app)
  expect(await apps.listApplications(signal)).toStrictEqual([app])
  expect(await apps.installApplication(install)).toStrictEqual(credential)
  expect(await apps.listApplicationInstallations(signal)).toStrictEqual([
    installation,
    revoked,
  ])
  expect(await apps.rotateApplicationSecret(installationId)).toStrictEqual(
    rotated,
  )
  expect(await apps.setApplicationProjectGrant(project, access)).toStrictEqual(
    grant,
  )
  expect(
    await apps.listApplicationProjectGrants(installationId, signal),
  ).toStrictEqual([grant])
  await apps.removeApplicationProjectGrant(project)
  await apps.uninstallApplication(installationId)
  const teams = connectPlanningTeams(token)
  expect(await teams.getOrganizationDirectory(signal)).toStrictEqual(directory)
  expect(await teams.createPlanningTeam(create)).toStrictEqual(team)
  expect(await teams.listPlanningTeams(signal)).toStrictEqual([summary])
  expect(await teams.getPlanningTeam(teamId, signal)).toStrictEqual(team)
  expect(await teams.updatePlanningTeam(teamId, replace)).toStrictEqual(changed)
}

const { signal } = new AbortController()
const apps = connectApplications(() => 'csrf')
const teams = connectPlanningTeams(() => 'csrf')

it('requires distinct scopes, explicit rosters and a revision before sending changes', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const duplicate = { ...registration, scopes: [...scopes, ...scopes] }
  await expect(apps.createApplication(duplicate)).rejects.toThrow(
    'TRANSPORT_BODY',
  )
  await expect(
    apps.installApplication({ ...install, scopes: [] }),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(
    apps.setApplicationProjectGrant(project, {
      role: 'viewer',
      automationAssign: true,
    }),
  ).rejects.toThrow('TRANSPORT_BODY')
  for (const bad of [
    { ...create, active: true },
    { ...create, departmentIds: [] },
    { ...create, departmentIds: [department.id.toUpperCase()] },
    { ...create, toJSON: () => ({ ...create, memberIds: undefined }) },
    { ...create, spaceIds: [] },
    { ...create, memberIds: ['maya', 'maya'] },
  ])
    await expect(teams.createPlanningTeam(bad)).rejects.toThrow(
      'TRANSPORT_BODY',
    )
  await expect(
    teams.updatePlanningTeam(teamId, { ...replace, revision: 0 }),
  ).rejects.toThrow('TRANSPORT_PRECONDITION')
  await expect(
    teams.getPlanningTeam('00000000-0000-0000-0000-000000000000', signal),
  ).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
})

it('rejects unknown scopes, mismatched credentials and grants for another installation', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  send.mockResolvedValueOnce(
    Response.json({ items: [{ ...app, scopes: ['events:write'] }] }),
  )
  await expect(apps.listApplications(signal)).rejects.toThrow()
  for (const wrong of [
    revoked,
    { ...installation, id: 'another' },
    { ...installation, credentialRevision: 0 },
  ]) {
    send.mockResolvedValueOnce(
      Response.json({ ...credential, installation: wrong }),
    )
    await expect(apps.rotateApplicationSecret(installationId)).rejects.toThrow(
      /^APPLICATION_CREDENTIAL$/,
    )
  }
  for (const wrong of [
    { installationId: 'another' },
    { role: 'viewer' },
    { automationAssign: null },
  ]) {
    send.mockResolvedValueOnce(
      Response.json({ items: [{ ...grant, ...wrong }] }),
    )
    await expect(
      apps.listApplicationProjectGrants(installationId, signal),
    ).rejects.toThrow()
  }
})

it('checks team identities, closed department rows and the planning revision conflict', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  send.mockResolvedValueOnce(
    Response.json({
      ...directory,
      departments: [{ ...department, extra: true }],
    }),
  )
  await expect(teams.getOrganizationDirectory(signal)).rejects.toThrow()
  send.mockResolvedValueOnce(Response.json({ items: [team] }))
  await expect(teams.listPlanningTeams(signal)).rejects.toThrow()
  for (const wrong of [
    { id: department.id },
    { departmentIds: null },
    { extra: true },
  ]) {
    send.mockResolvedValueOnce(Response.json({ ...team, ...wrong }))
    await expect(teams.getPlanningTeam(teamId, signal)).rejects.toThrow()
  }
  const code = 'stale_planning_team_revision'
  send.mockResolvedValueOnce(
    Response.json({ code, message: '' }, { status: 409 }),
  )
  await expect(teams.updatePlanningTeam(teamId, replace)).rejects.toMatchObject(
    { code, recovery: 'diff' },
  )
})
