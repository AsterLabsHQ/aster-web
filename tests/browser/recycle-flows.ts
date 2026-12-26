import { expect, type Locator, type Page } from '@playwright/test'
import {
  member as me,
  modules,
  projects,
  relations,
  spaces,
  types,
} from './session'

type RecycledSpace = {
  id: string
  name: string
  revision: number
  deletedAt: string
}
type RecycledProject = {
  id: string
  spaceId: string
  name: string
  revision: number
  deletedAt: string
}

const firstPage = { timeout: 20_000 }
const missing = { status: 404, json: { code: 'not_found', message: '' } }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })

async function serveRecycle(
  page: Page,
  initial: {
    spaces?: RecycledSpace[]
    projects?: RecycledProject[]
    pageSize?: number
    role?: string
  } = {},
) {
  let activeSpaces = spaces.map((space) => ({ ...space }))
  let activeProjects = projects.map((project) => ({ ...project }))
  let recycledSpaces: RecycledSpace[] = [...(initial.spaces ?? [])]
  let recycledProjects: RecycledProject[] = [...(initial.projects ?? [])]
  const spaceRevisions = new Map(activeSpaces.map((s) => [s.id, 4]))
  const projectRevisions = new Map(activeProjects.map((p) => [p.id, 6]))
  const refusals = new Map<string, { status: number; code: string }>()
  const sent: string[] = []
  const pageSize = initial.pageSize ?? 20
  const role = initial.role ?? 'admin'

  // The next page starts after an item, also when others left the list meanwhile.
  function paginate<Item extends { deletedAt: string }>(
    items: Item[],
    cursor: string | null,
  ) {
    const left = items.filter(
      ({ deletedAt }) => cursor === null || deletedAt < cursor,
    )
    const slice = left.slice(0, pageSize)
    const last = slice.at(-1)
    return left.length > pageSize && last
      ? { items: slice, nextCursor: last.deletedAt }
      : { items: slice }
  }

  await page.route('/open/v1/spaces', (route) =>
    route.fulfill({ json: { items: activeSpaces } }),
  )
  await page.route('/open/v1/projects', (route) =>
    route.fulfill({ json: { items: activeProjects } }),
  )
  await page.route('/open/v1/spaces/*/settings', async (route) => {
    const id = new URL(route.request().url()).pathname.split('/')[4]
    const space = activeSpaces.find((s) => s.id === id)
    if (!space) {
      await route.fulfill(missing)
      return
    }
    await route.fulfill({
      json: {
        spaceId: space.id,
        name: space.name,
        iconKey: space.iconKey ?? '',
        baseTimeZone: 'UTC',
        showLateNodes: false,
        revision: 1,
      },
    })
  })
  await page.route('/open/v1/projects/*/workspace', async (route) => {
    const id = new URL(route.request().url()).pathname.split('/')[4]
    const project = activeProjects.find((p) => p.id === id)
    if (!project) {
      await route.fulfill(missing)
      return
    }
    await route.fulfill({ json: { project, role, types, modules, relations } })
  })
  await page.route('/open/v1/spaces/*/lifecycle', async (route) => {
    const id = new URL(route.request().url()).pathname.split('/')[4] ?? ''
    const space = activeSpaces.find((s) => s.id === id)
    if (!space) {
      await route.fulfill(missing)
      return
    }
    sent.push('space-lifecycle ' + id)
    await route.fulfill({
      json: {
        id: space.id,
        name: space.name,
        revision: spaceRevisions.get(id) ?? 1,
      },
    })
  })
  await page.route('/open/v1/spaces/*:recycle', async (route) => {
    const request = route.request()
    expect(request.headers()['x-csrf-token']).toBe(me.csrfToken)
    const segment = new URL(request.url()).pathname.split('/')[4] ?? ''
    const id = segment.slice(0, -':recycle'.length)
    const body = request.postDataJSON() as {
      revision: number
      confirmName: string
    }
    sent.push(
      `recycle-space ${id} ${String(body.revision)} ${body.confirmName}`,
    )
    const refusal = refusals.get('recycle-space ' + id)
    refusals.delete('recycle-space ' + id)
    if (refusal) {
      await route.fulfill({
        status: refusal.status,
        json: { code: refusal.code, message: '' },
      })
      return
    }
    const space = activeSpaces.find((s) => s.id === id)
    if (!space) {
      await route.fulfill(missing)
      return
    }
    const nextRevision = (spaceRevisions.get(id) ?? 1) + 1
    spaceRevisions.set(id, nextRevision)
    activeSpaces = activeSpaces.filter((s) => s.id !== id)
    const entry: RecycledSpace = {
      id: space.id,
      name: space.name,
      revision: nextRevision,
      deletedAt: '2026-12-20T10:00:00Z',
    }
    recycledSpaces = [entry, ...recycledSpaces]
    await route.fulfill({ json: entry })
  })
  await page.route(/\/open\/v1\/spaces\/recycle-bin/, async (route) => {
    const url = new URL(route.request().url())
    if (route.request().method() === 'GET') {
      await route.fulfill({
        json: paginate(recycledSpaces, url.searchParams.get('cursor')),
      })
      return
    }
    expect(route.request().headers()['x-csrf-token']).toBe(me.csrfToken)
    const segment = url.pathname.split('/')[5] ?? ''
    const id = segment.slice(0, -':restore'.length)
    const body = route.request().postDataJSON() as { revision: number }
    sent.push(`restore-space ${id} ${String(body.revision)}`)
    const entry = recycledSpaces.find((s) => s.id === id)
    if (!entry) {
      await route.fulfill(missing)
      return
    }
    recycledSpaces = recycledSpaces.filter((s) => s.id !== id)
    const nextRevision = entry.revision + 1
    spaceRevisions.set(id, nextRevision)
    const original = spaces.find((s) => s.id === id)
    activeSpaces = [
      ...activeSpaces,
      original ?? { id: entry.id, name: entry.name, role: 'admin' },
    ]
    await route.fulfill({
      json: { id: entry.id, name: entry.name, revision: nextRevision },
    })
  })
  await page.route('/open/v1/projects/*/lifecycle', async (route) => {
    const id = new URL(route.request().url()).pathname.split('/')[4] ?? ''
    const project = activeProjects.find((p) => p.id === id)
    if (!project) {
      await route.fulfill(missing)
      return
    }
    sent.push('project-lifecycle ' + id)
    await route.fulfill({
      json: {
        id: project.id,
        spaceId: project.spaceId,
        name: project.name,
        revision: projectRevisions.get(id) ?? 1,
      },
    })
  })
  await page.route('/open/v1/projects/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() !== 'DELETE') {
      await route.fallback()
      return
    }
    expect(request.headers()['x-csrf-token']).toBe(me.csrfToken)
    const id = url.pathname.split('/')[4] ?? ''
    const rev = url.searchParams.get('revision') ?? ''
    sent.push(`delete-project ${id} ${rev}`)
    const refusal = refusals.get('delete-project ' + id)
    refusals.delete('delete-project ' + id)
    if (refusal) {
      await route.fulfill({
        status: refusal.status,
        json: { code: refusal.code, message: '' },
      })
      return
    }
    const project = activeProjects.find((p) => p.id === id)
    if (!project) {
      await route.fulfill(missing)
      return
    }
    const nextRevision = (projectRevisions.get(id) ?? 1) + 1
    projectRevisions.set(id, nextRevision)
    activeProjects = activeProjects.filter((p) => p.id !== id)
    const entry: RecycledProject = {
      id: project.id,
      spaceId: project.spaceId,
      name: project.name,
      revision: nextRevision,
      deletedAt: '2026-12-21T10:00:00Z',
    }
    recycledProjects = [entry, ...recycledProjects]
    await route.fulfill({ json: entry })
  })
  await page.route(/\/open\/v1\/projects\/recycle-bin/, async (route) => {
    const url = new URL(route.request().url())
    if (route.request().method() === 'GET') {
      await route.fulfill({
        json: paginate(recycledProjects, url.searchParams.get('cursor')),
      })
      return
    }
    expect(route.request().headers()['x-csrf-token']).toBe(me.csrfToken)
    const segment = url.pathname.split('/')[5] ?? ''
    const id = segment.slice(0, -':restore'.length)
    const body = route.request().postDataJSON() as { revision: number }
    sent.push(`restore-project ${id} ${String(body.revision)}`)
    const entry = recycledProjects.find((p) => p.id === id)
    if (!entry) {
      await route.fulfill(missing)
      return
    }
    recycledProjects = recycledProjects.filter((p) => p.id !== id)
    const nextRevision = entry.revision + 1
    projectRevisions.set(id, nextRevision)
    activeProjects = [
      ...activeProjects,
      { id: entry.id, spaceId: entry.spaceId, name: entry.name },
    ]
    await route.fulfill({
      json: {
        id: entry.id,
        spaceId: entry.spaceId,
        name: entry.name,
        revision: nextRevision,
      },
    })
  })
  return { sent, refusals }
}

async function recycleSpaceAndUndo(page: Page) {
  const { sent } = await serveRecycle(page, { role: 'editor' })
  // Regular members see no recycle entry on spaces or projects.
  await page.goto('/s/studio/settings', { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await expect(main).toContainText(
    'Only space administrators can change settings',
    firstPage,
  )
  await expect(button(main, 'Move to recycle bin')).toHaveCount(0)
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Apollo',
    firstPage,
  )
  await button(main, 'More').click()
  await expect(
    page.getByRole('menuitem', { name: 'Archive and recycle bin' }),
  ).toBeVisible()
  await expect(
    page.getByRole('menuitem', { name: 'Move to recycle bin' }),
  ).toHaveCount(0)

  // Space administrator moves Design to recycle bin after confirming its exact name.
  await page.goto('/s/design/settings', { waitUntil: 'commit' })
  await button(main, 'Move to recycle bin').click(firstPage)
  const dialog = page.getByRole('dialog', {
    name: 'Move Design to recycle bin?',
  })
  const input = dialog.getByRole('textbox', { name: 'Name' })
  await input.fill('Wrong')
  await button(dialog, 'Move to recycle bin').click()
  await expect(dialog.getByRole('alert')).toHaveText(
    'Enter the exact space name.',
  )
  await expect(input).toBeFocused()
  expect(sent).toEqual([])

  await input.fill('Design')
  await button(dialog, 'Move to recycle bin').click()
  await expect(page).toHaveURL('/')
  await expect(main.getByRole('link', { name: 'Design' })).toHaveCount(0)
  const notice = page.getByRole('region', { name: 'Notifications' })
  await expect(notice).toContainText('Design moved to recycle bin')
  await notice.getByRole('button', { name: 'Undo' }).click()
  await expect(notice).toContainText('Design restored')
  await expect(main.getByRole('link', { name: 'Design' })).toBeVisible()
  expect(sent).toEqual([
    'space-lifecycle design',
    'recycle-space design 4 Design',
    'restore-space design 5',
  ])
}

async function recycleProjectAndRestore(page: Page) {
  const { sent, refusals } = await serveRecycle(page, { role: 'admin' })
  refusals.set('delete-project apollo', {
    status: 409,
    code: 'project_has_cross_project_plan_dependencies',
  })
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await button(main, 'More').click(firstPage)
  await page
    .getByRole('menuitem', { name: 'Move to recycle bin', exact: true })
    .click()
  const question = page.getByRole('alertdialog', {
    name: 'Move Apollo to recycle bin?',
  })
  await button(question, 'Move to recycle bin').click()
  await expect(question.getByRole('alert')).toHaveText(
    'Other projects or spaces still depend on this. Remove those links first.',
  )

  await button(question, 'Move to recycle bin').click()
  await expect(page).toHaveURL('/s/design')
  await expect(main.getByRole('link', { name: 'Apollo' })).toHaveCount(0)
  await expect(
    page.getByRole('region', { name: 'Notifications' }),
  ).toContainText('Apollo moved to recycle bin')

  await page.goto('/', { waitUntil: 'commit' })
  await button(main, 'Recycle bin').click(firstPage)
  await expect(page).toHaveURL('/recycle-bin')
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Recycle bin',
    firstPage,
  )
  const projectList = main.getByRole('list', { name: 'Projects' })
  await expect(projectList.getByRole('listitem')).toContainText('Apollo')
  await expect(projectList.getByRole('listitem')).toContainText('Design')

  await button(projectList, 'Restore Apollo').click()
  await expect(main.getByRole('region', { name: 'Projects' })).toBeFocused()
  const notice = page.getByRole('region', { name: 'Notifications' })
  await expect(notice).toContainText('Apollo restored')
  await notice.getByRole('button', { name: 'Open' }).click()
  await expect(page).toHaveURL('/s/design/p/apollo')
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Apollo',
  )
  expect(sent).toEqual([
    'project-lifecycle apollo',
    'delete-project apollo 6',
    'project-lifecycle apollo',
    'delete-project apollo 6',
    'restore-project apollo 7',
  ])
}

async function restoreTwoPagesByKeyboard(page: Page) {
  const deletedSpaces: RecycledSpace[] = [
    {
      id: 'alpha',
      name: 'Alpha',
      revision: 2,
      deletedAt: '2026-12-22T10:00:00Z',
    },
    {
      id: 'beta',
      name: 'Beta',
      revision: 2,
      deletedAt: '2026-12-21T10:00:00Z',
    },
    {
      id: 'gamma',
      name: 'Gamma',
      revision: 2,
      deletedAt: '2026-12-20T10:00:00Z',
    },
    {
      id: 'delta',
      name: 'Delta',
      revision: 2,
      deletedAt: '2026-12-19T10:00:00Z',
    },
  ]
  await serveRecycle(page, { spaces: deletedSpaces, pageSize: 1 })
  await page.goto('/recycle-bin', { waitUntil: 'commit' })
  const main = page.getByRole('main')
  const list = main.getByRole('list', { name: 'Spaces' })
  await expect(list.getByRole('listitem')).toHaveCount(1, firstPage)

  // The first page is empty now, but the bin is not.
  await button(list, 'Restore Alpha').press('Enter')
  await expect(main.getByRole('region', { name: 'Spaces' })).toBeFocused()
  const more = button(main, 'Load more')
  await more.press('Enter')
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(more).toBeFocused()
  await more.press('Enter')
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await more.press('Enter')
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await expect(more).toHaveCount(0)
  await expect(main.getByText('That’s everything')).toBeFocused()

  await button(list, 'Restore Beta').press('Enter')
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(button(list, 'Restore Gamma')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(button(list, 'Restore Delta')).toBeFocused()
}

export const recycleFlows = [
  [
    'a space administrator recycles a space and undoes it',
    'editor',
    recycleSpaceAndUndo,
  ],
  [
    'a project administrator recycles and restores a project',
    'admin',
    recycleProjectAndRestore,
  ],
  [
    'the recycle bin loads more pages and keeps focus on keyboard restore',
    'admin',
    restoreTwoPagesByKeyboard,
  ],
] as const
