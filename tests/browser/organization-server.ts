import { expect, type Page, type Route } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { member, noContent, sessionPath } from './session'

type Schema = components['schemas']
const createdAt = '2026-12-11T11:00:00Z'
const applications = '/open/v1/applications'
const installations = '/open/v1/application-installations'
const installationId = 'runner-install'
const installed = installations + '/' + installationId
const scope = ['work_items:read', 'work_items:write', 'events:read'] as const
const definition: Schema['Application'] = {
  id: 'runner',
  name: 'Rule runner',
  scopes: [...scope],
  visibility: 'private',
  ownerTenantId: member.tenantId,
  createdAt,
}

function administrator(page: Page) {
  return page.route(sessionPath, (route) =>
    route.fulfill({ json: { ...member, tenantAdmin: true } }),
  )
}

function write(route: Route, method: string) {
  const request = route.request()
  expect(request.method()).toBe(method)
  expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
  expect(request.headers()['idempotency-key']).toBeUndefined()
  return request
}

function refusal(route: Route, status: number, code: string) {
  return route.fulfill({ status, json: { code, message: 'Server detail' } })
}

export async function serveApplications(
  page: Page,
  mode: 'new' | 'shared' | 'installed',
) {
  await administrator(page)
  const state = {
    created: [] as unknown[],
    installs: [] as unknown[],
    grants: [] as unknown[],
    revocations: 0,
    removals: 0,
  }
  const installation: Schema['ApplicationInstallation'] = {
    id: installationId,
    applicationId: definition.id,
    name: definition.name,
    tenantId: member.tenantId,
    createdAt,
    credentialRevision: 1,
    authorizedScopes: [...scope],
  }
  let grant: Schema['ApplicationProjectGrant'] | undefined
  const credentials = (clientSecret: string) => ({
    installation,
    clientId: installationId,
    clientSecret,
  })
  const registered = mode === 'installed' ? [definition] : []
  const list = mode === 'installed' ? [installation] : []
  await page.route(applications, async (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: { items: registered } })
    state.created.push(write(route, 'POST').postDataJSON())
    registered.push(definition)
    await route.fulfill({ status: 201, json: definition })
  })
  await page.route(installations, async (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: { items: list } })
    const input = write(
      route,
      'POST',
    ).postDataJSON() as Schema['InstallApplication']
    state.installs.push(input)
    if (mode === 'new' && state.installs.length === 1) return route.abort()
    installation.authorizedScopes = input.scopes
    list.push(installation)
    await route.fulfill({ status: 201, json: credentials('first-access') })
  })
  await page.route(installed + ':rotate-secret', async (route) => {
    write(route, 'POST')
    installation.credentialRevision++
    await route.fulfill({ json: credentials('next-access') })
  })
  await page.route(installed, async (route) => {
    write(route, 'DELETE')
    state.revocations++
    installation.revokedAt = '2026-12-12T11:00:00Z'
    grant = undefined
    await noContent(route)
  })
  await page.route(installed + '/projects', (route) =>
    route.fulfill({ json: { items: grant ? [grant] : [] } }),
  )
  await page.route(installed + '/projects/apollo', async (route) => {
    if (route.request().method() === 'DELETE') {
      write(route, 'DELETE')
      state.removals++
      grant = undefined
      return noContent(route)
    }
    const body = write(route, 'PUT').postDataJSON() as Pick<
      Schema['ApplicationProjectGrant'],
      'role' | 'automationAssign'
    >
    state.grants.push(body)
    if (state.grants.length === 1)
      return refusal(route, 403, 'project_admin_required')
    grant = { ...body, installationId, projectId: 'apollo' }
    await route.fulfill({ json: grant })
  })
  return state
}

const teams = '/open/v1/planning-teams'
export const departmentId = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91'

export async function serveTeams(page: Page) {
  await page.route('/open/v1/tenant/members', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: member.memberId,
            kind: 'human',
            name: member.name,
            active: true,
            status: 'active',
            tenantRole: 'admin',
            login: member.login,
            loginActivated: true,
            lastLoginAt: null,
          },
        ],
      },
    }),
  )
  await page.route('/open/v1/tenant/organization-directory', (route) =>
    route.fulfill({
      json: {
        revision: 4,
        reportingLines: [],
        departments: [
          {
            id: departmentId,
            key: 'product',
            name: 'Product design',
            active: true,
            memberIds: [],
          },
        ],
      },
    }),
  )
  const writes: Schema['PlanningTeamInput'][] = []
  const identity = {
    id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92',
    createdAt,
    updatedAt: createdAt,
  }
  let current: Schema['PlanningTeam'] | undefined
  await page.route(teams, async (route) => {
    if (route.request().method() === 'GET') {
      const items = []
      if (current) {
        const { name, visibility, active, revision } = current
        items.push({ ...identity, name, visibility, active, revision })
      }
      return route.fulfill({ json: { items } })
    }
    const input = write(
      route,
      'POST',
    ).postDataJSON() as Schema['PlanningTeamInput']
    writes.push(input)
    current = {
      ...identity,
      memberIds: [],
      departmentIds: [],
      ...input,
      active: true,
      revision: 1,
    }
    await route.fulfill({ status: 201, json: current })
  })
  await page.route(teams + '/' + identity.id, async (route) => {
    if (!current) throw Error('Expected a created team')
    if (route.request().method() === 'GET')
      return route.fulfill({ json: current })
    const input = write(
      route,
      'PUT',
    ).postDataJSON() as Schema['PlanningTeamInput']
    writes.push(input)
    if (writes.length === 2) {
      current = {
        ...current,
        name: 'Updated elsewhere',
        spaceIds: ['design', 'studio'],
        revision: 2,
      }
      return refusal(route, 409, 'stale_planning_team_revision')
    }
    current = { ...current, ...input, revision: current.revision + 1 }
    await route.fulfill({ json: current })
  })
  return writes
}
