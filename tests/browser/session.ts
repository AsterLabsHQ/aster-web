import { expect, type Page, type Route } from '@playwright/test'

export const sessionPath = '/open/v1/auth/session'
export const member = {
  tenantId: 'north',
  memberId: 'maya',
  name: 'Maya Patel',
  login: 'maya.patel',
  canChangePassword: true,
  tenantAdmin: false,
  expiresAt: new Date(Date.now() + 8 * 3_600_000).toISOString(),
  renewableUntil: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  csrfToken: 'token-of-maya',
}
// WebKit adds a content type to an empty answer that a test writes itself.
export const noContent = (route: Route) =>
  route.continue({ url: new URL('/no-content', route.request().url()).href })

export const invitation = {
  tenantName: 'Orbit Labs',
  memberName: 'Maya Patel',
  login: 'maya.patel',
  expiresAt: '2027-01-01T00:00:00Z',
}

export const spaces = [
  { id: 'design', name: 'Design', iconKey: 'shapes', role: 'admin' },
  { id: 'studio', name: 'Studio', iconKey: 'film', role: 'member' },
  { id: 'home', name: 'Everyone', role: 'member' },
]
export const projects = [
  { id: 'apollo', name: 'Apollo', spaceId: 'design' },
  { id: 'voyager', name: 'Voyager', spaceId: 'design' },
  { id: 'trailer.v2', name: 'Trailer', spaceId: 'studio' },
]
export const templates = [
  {
    id: 'software',
    name: 'Software',
    description: 'Track features, bugs and releases.',
    revision: 1,
    sampleDataAvailable: false,
  },
  {
    id: 'content',
    name: 'Content',
    description: 'Plan articles, reviews and launches.',
    revision: 1,
    sampleDataAvailable: true,
  },
  {
    id: 'design-kit',
    name: 'Design kit',
    description: 'Custom workflow for Design.',
    spaceId: 'design',
    revision: 3,
    sampleDataAvailable: false,
  },
  {
    id: 'studio-kit',
    name: 'Studio kit',
    description: 'Custom workflow for Studio.',
    spaceId: 'studio',
    revision: 2,
    sampleDataAvailable: false,
  },
]
export const modules = [
  { id: 'story', typeId: 'story', name: 'Story', icon: 'bookmark' },
  { id: 'task', typeId: 'task', name: 'Task', icon: 'list' },
  { id: 'old', typeId: 'old', name: 'Retired', hidden: true },
]

export const relations = [
  {
    id: 'parts',
    name: 'Tasks',
    reverseName: 'Story',
    sourceTypeId: 'story',
    targetTypeId: 'task',
  },
  {
    id: 'blocks',
    name: 'Blocks',
    reverseName: 'Blocked by',
    sourceTypeId: 'story',
    targetTypeId: 'story',
  },
]

export const types = [
  { id: 'story', name: 'Story', isTask: false, fields: [] },
  { id: 'task', name: 'Task', isTask: true, fields: [] },
]

// Answers for the member who is signed in, for as long as `isOpen` says so.
export async function serveSpaces(
  page: Page,
  isOpen = () => true,
  role = 'editor',
) {
  const answer = (json: () => unknown) => async (route: Route) => {
    if (isOpen()) await route.fulfill({ json: json() })
    else
      await route.fulfill({
        status: 401,
        json: { code: 'unauthenticated', message: '' },
      })
  }
  await page.route(
    '/open/v1/spaces',
    answer(() => ({ items: spaces })),
  )
  await page.route(
    '/open/v1/projects',
    answer(() => ({ items: projects })),
  )
  await page.route(
    '/open/v1/spaces/design/access-policy',
    answer(() => ({ revision: 0, approverMemberIds: [] })),
  )
  await page.route(
    '/open/v1/spaces/design/members',
    answer(() => ({ items: [] })),
  )
  await page.route(
    '/open/v1/*/*/access-requests?*',
    answer(() => ({ items: [] })),
  )
  await page.route(
    '/open/v1/me/notifications/unread-count',
    answer(() => ({ unreadCount: 0 })),
  )
  await page.route(
    '**/open/v1/spaces/*/panorama-view-recycle-bin*',
    answer(() => ({ items: [] })),
  )
  // Opening an item is reported there.
  await page.route('/open/v1/me/recent-items', async (route) => {
    if (route.request().method() === 'POST')
      await route.fulfill({ status: 204 })
    else await route.fulfill({ json: { items: [] } })
  })
  // Nobody else changes anything, unless a flow says so.
  await page.route(
    '**/open/v1/projects/*/records:changes',
    answer(() => ({
      cursor: 'here',
      hasMore: false,
      configRevision: 1,
      items: [],
      unavailableIds: [],
    })),
  )
  await page.route(
    '**/open/v1/projects/*/views',
    answer(() => ({ items: [] })),
  )
  await page.route('**/open/v1/projects/*/record-batches', (route) =>
    route.request().method() === 'GET'
      ? answer(() => ({ items: [] }))(route)
      : route.fallback(),
  )
  for (const project of projects)
    await page.route(
      '/open/v1/projects/' + project.id + '/workspace',
      answer(() => ({ project, role, types, modules, relations })),
    )
}

type CreatedProjectBody = {
  name: string
  spaceId: string
  templateId?: string
  templateRevision?: number
  includeSampleData?: boolean
}

// Handles creating spaces and projects and serves the updated lists and workspaces.
export async function servePlaces(page: Page, role = 'editor') {
  const spaceList = [...spaces]
  const projectList = [...projects]
  const createdSpaces = new Map<string, (typeof spaces)[number]>()
  const state = {
    spaces: [] as { name: string; key: string }[],
    loseSpaceReply: false,
    projects: [] as { body: CreatedProjectBody; key: string | undefined }[],
    refuse: undefined as { status: number; code: string } | undefined,
  }
  await page.route('/open/v1/spaces', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ json: { items: spaceList } })
      return
    }
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    const { name } = request.postDataJSON() as { name: string }
    const key = request.headers()['idempotency-key']
    if (key === undefined || key === '') throw Error('Missing space key')
    state.spaces.push({ name, key })
    const previous = createdSpaces.get(key)
    if (previous) {
      expect(previous.name).toBe(name)
      await route.fulfill({ status: 201, json: previous })
      return
    }
    const { refuse } = state
    state.refuse = undefined
    if (refuse) {
      await route.fulfill({
        status: refuse.status,
        json: { code: refuse.code, message: '' },
      })
      return
    }
    const created = {
      id: 'ops-' + String(spaceList.length + 1),
      name,
      role: 'admin',
    }
    spaceList.push(created)
    createdSpaces.set(key, created)
    if (state.loseSpaceReply) {
      state.loseSpaceReply = false
      await route.abort('timedout')
      return
    }
    await route.fulfill({ status: 201, json: created })
  })
  await page.route('/open/v1/templates', (route) =>
    route.fulfill({ json: { items: templates } }),
  )
  await page.route('/open/v1/projects', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ json: { items: projectList } })
      return
    }
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    const body = request.postDataJSON() as CreatedProjectBody
    state.projects.push({ body, key: request.headers()['idempotency-key'] })
    const { refuse } = state
    state.refuse = undefined
    if (refuse) {
      await route.fulfill({
        status: refuse.status,
        json: { code: refuse.code, message: '' },
      })
      return
    }
    const created = {
      id: 'nova-' + String(projectList.length + 1),
      name: body.name,
      spaceId: body.spaceId,
    }
    projectList.push(created)
    await route.fulfill({ status: 201, json: created })
  })
  await page.route('/open/v1/projects/*/workspace', async (route) => {
    const id = new URL(route.request().url()).pathname.split('/')[4]
    const project = projectList.find((item) => item.id === id)
    if (!project)
      await route.fulfill({
        status: 404,
        json: { code: 'not_found', message: '' },
      })
    else
      await route.fulfill({
        json: { project, role, types, modules, relations },
      })
  })
  return state
}

export async function signedIn(page: Page, role?: string) {
  await page.route(sessionPath, (route) => route.fulfill({ json: member }))
  await serveSpaces(page, undefined, role)
}

// Chooses the theme and the density in the menu of the account.
export async function setLook(
  page: Page,
  { dark, compact }: { dark: boolean; compact: boolean },
) {
  const items = page.getByRole('menuitemcheckbox')
  for (const [index, wanted] of [dark, compact].entries()) {
    if (!wanted) continue
    await page.getByRole('button', { name: member.name }).click()
    await items.nth(index).click()
    await expect(items.nth(index)).toBeChecked()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toBeHidden()
  }
}
