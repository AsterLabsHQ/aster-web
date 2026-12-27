import { expect, type Page, type Route } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { recordId } from './records'
import { member, noContent, sessionPath } from './session'

type Api = components['schemas']
type Input = Api['MemberHandoverInput']
type Preview = Api['MemberHandoverPreview']
const project = '/open/v1/projects/apollo'
const handovers = project + '/member-handovers'
const batch: Api['RecordBatch'] = {
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e98',
  action: 'update',
  handover: true,
  status: 'queued',
  totalItems: 1,
  changedItems: 0,
  rejectedItems: 0,
  createdAt: '2026-12-03T09:00:00Z',
  expiresAt: '2026-12-04T09:00:00Z',
}
const batchPath = project + '/record-batches/'
const preview: Preview = {
  assigneeItems: 1,
  roleItems: 0,
  nodeOwnerItems: 0,
  soleActiveNodeItems: 0,
  hiddenItems: 0,
  blockedItems: 0,
  eligibleItems: 1,
  rejections: [],
  previewHash: 'a'.repeat(64),
}
export const frozen = {
  id: recordId,
  code: 'record_frozen',
  message: 'SERVER_ONLY',
}
export const failed = { ...frozen, id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e99' }
const source = {
  id: 'liam',
  name: 'Liam Chen',
  kind: 'human',
  disabled: false,
  role: 'editor',
}

export async function serveHandover(page: Page, admin = true) {
  const state = {
    people: [
      {
        ...source,
        id: member.memberId,
        name: member.name,
        role: admin ? 'admin' : 'editor',
      },
      source,
      { ...source, id: 'rosa', name: 'Rosa Lind', role: 'viewer' },
      { ...source, id: 'noor', name: 'Noor Haddad', disabled: true },
      { ...source, id: 'bot', name: 'Triage Bot', kind: 'agent' },
    ],
    removals: 0,
    previews: [] as Input[],
    starts: [] as Input[],
    preview: structuredClone(preview),
    stale: false,
    forbidden: false,
    running: false,
    rejected: 0,
  }
  await page.route(project + '/members', (route) =>
    route.fulfill({ json: { items: state.people } }),
  )
  await page.route(project + '/members/liam', async (route) => {
    expect(route.request().method()).toBe('DELETE')
    if (++state.removals === 1) {
      await route.fulfill({
        status: 409,
        json: { code: 'member_has_assignments', message: 'SERVER_ONLY' },
      })
      return
    }
    state.people = state.people.filter(({ id }) => id !== source.id)
    await noContent(route)
  })
  function input(route: Route) {
    const request = route.request()
    expect(request.method()).toBe('POST')
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    return request.postDataJSON() as Input
  }
  await page.route(handovers + ':preview', (route) => {
    state.previews.push(input(route))
    return route.fulfill({ json: state.preview })
  })
  let current = batch
  await page.route(handovers, (route) => {
    state.starts.push(input(route))
    if (state.forbidden)
      return route.fulfill({
        status: 403,
        json: { code: 'project_admin_required', message: 'SERVER_ONLY' },
      })
    if (state.stale) {
      state.stale = false
      return route.fulfill({
        status: 409,
        json: { code: 'invalid_handover_preview', message: 'SERVER_ONLY' },
      })
    }
    current = {
      ...batch,
      id: batch.id.slice(0, -1) + String(state.starts.length),
      totalItems: state.preview.eligibleItems,
    }
    return route.fulfill({ status: 202, json: current })
  })
  await page.route(batchPath + '*', (route) => {
    expect(new URL(route.request().url()).pathname).toBe(batchPath + current.id)
    return route.fulfill({
      json: state.running
        ? { ...current, status: 'running' }
        : {
            ...current,
            status: 'completed',
            changedItems: current.totalItems - state.rejected,
            rejectedItems: state.rejected,
            finishedAt: '2026-12-03T09:02:00Z',
          },
    })
  })
  // Only one rejection is still visible, even if the total is higher.
  await page.route(batchPath + '*/rejections', (route) => {
    expect(new URL(route.request().url()).pathname).toBe(
      batchPath + current.id + '/rejections',
    )
    return route.fulfill({
      json: { items: state.rejected > 0 ? [failed] : [] },
    })
  })
  return state
}

export async function serveDeactivation(page: Page) {
  const state = await serveHandover(page)
  await page.route(sessionPath, (route) =>
    route.fulfill({ json: { ...member, tenantAdmin: true } }),
  )
  const person = {
    id: source.id,
    name: source.name,
    kind: source.kind,
    tenantRole: 'member',
    active: true,
    status: 'active',
    login: 'liam.chen',
    loginActivated: true,
    lastLoginAt: null,
  }
  await page.route('/open/v1/tenant/members', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            ...person,
            id: member.memberId,
            name: member.name,
            login: member.login,
            tenantRole: 'admin',
            active: true,
            status: 'active',
          },
          person,
        ],
      },
    }),
  )
  await page.route('/open/v1/tenant/members/liam/active', (route) => {
    expect(route.request().postDataJSON()).toEqual({ active: false })
    person.active = false
    person.status = 'suspended'
    state.people = state.people.map((one) =>
      one.id === source.id ? { ...one, disabled: true } : one,
    )
    return route.fulfill({ json: person })
  })
  return state
}
