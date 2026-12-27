import { expect, type Locator, type Page } from '@playwright/test'
import { serveDefinition } from './project-definitions'
import { member } from './session'

const space = '/open/v1/spaces/design/'
const directory = space + 'user-groups'
const address = '/s/design/groups'
const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const row = (page: Page, name: string) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: name })
const leadership = {
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90',
  name: 'Leadership',
}
const design = {
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91',
  name: 'Product design',
}
const grants = {
  revision: 5,
  adminDepartmentIds: [leadership.id],
  memberDepartmentIds: [design.id],
}
const systemGroups = [
  {
    id: 'admin',
    name: 'Administrators',
    memberIds: ['maya'],
    departmentIds: grants.adminDepartmentIds,
    departments: [leadership],
  },
  {
    id: 'member',
    name: 'Members',
    memberIds: ['maya', 'liam'],
    departmentIds: grants.memberDepartmentIds,
    departments: [design],
  },
]
const initial = {
  name: 'Reviewers',
  revision: 3,
  memberIds: ['maya'],
  departmentIds: [design.id],
  active: true,
}
type Group = typeof initial
type NewGroup = Omit<Group, 'active' | 'revision'>

async function serveGroups(page: Page, existing = true) {
  const state = {
    current: existing ? initial : undefined,
    created: [] as NewGroup[],
    updated: [] as Group[],
    reads: [] as number[],
  }
  const identity = { id: 'reviewers', spaceId: 'design' }
  const people = [
    { id: 'maya', name: member.name, role: 'admin', disabled: false },
    { id: 'liam', name: 'Liam Chen', role: 'member', disabled: false },
    { id: 'noor', name: 'Noor Haddad', role: 'member', disabled: true },
  ]
  await page.route(space + 'members', (route) =>
    route.fulfill({
      json: { items: people.map((person) => ({ ...person, kind: 'human' })) },
    }),
  )
  function detail(group: Group) {
    return {
      ...identity,
      ...group,
      departments: group.departmentIds.includes(design.id) ? [design] : [],
    }
  }
  await page.route(directory, async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      const customGroups = []
      if (state.current) {
        const { name, revision, active } = state.current
        // Liam belongs through his department even when only Maya was picked.
        customGroups.push({
          ...identity,
          name,
          revision,
          active,
          memberCount: 2,
        })
      }
      await route.fulfill({
        json: {
          systemGroups,
          customGroups,
          departmentGrantRevision: grants.revision,
        },
      })
      return
    }
    expect(request.method()).toBe('POST')
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    const body = request.postDataJSON() as NewGroup
    state.created.push(body)
    state.current = { ...body, revision: 1, active: true }
    await route.fulfill({ status: 201, json: detail(state.current) })
  })
  await page.route(directory + '/reviewers', async (route) => {
    const request = route.request()
    if (!state.current) throw new Error('Group not created yet')
    if (request.method() === 'GET') {
      state.reads.push(state.current.revision)
      await route.fulfill({ json: detail(state.current) })
      return
    }
    expect(request.method()).toBe('PUT')
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    const body = request.postDataJSON() as Group
    state.updated.push(body)
    if (body.revision !== state.current.revision) {
      await route.fulfill({
        status: 409,
        json: { code: 'stale_permission_group_revision', message: '' },
      })
      return
    }
    state.current = { ...body, revision: body.revision + 1 }
    await route.fulfill({ json: detail(state.current) })
  })
  return state
}

async function closePicker(page: Page) {
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

async function createGroup(page: Page) {
  const state = await serveGroups(page, false)
  const searches: Record<string, string>[] = []
  await page.route(space + 'user-group-departments?*', (route) => {
    const query = Object.fromEntries(
      new URL(route.request().url()).searchParams,
    )
    searches.push(query)
    const items = query.search === 'duct' ? [{ ...design, key: 'product' }] : []
    return route.fulfill({ json: { items } })
  })
  await page.goto('/s/design', { waitUntil: 'commit' })
  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  await sidebar.getByRole('link', { name: 'Groups' }).click(firstPage)
  await expect(page).toHaveURL(address)
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Groups of Design',
  )
  await expect(row(page, 'Administrators')).toContainText('1 person')
  await expect(row(page, 'Members')).toContainText('2 people')
  const open = button(page, 'New group')
  await open.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'New group' })
  const name = dialog.getByRole('textbox', { name: 'Name' })
  await expect(name).toBeFocused()
  await expect(name).toBeInViewport()
  await name.fill('  Reviewers  ')
  await dialog.getByRole('combobox', { name: 'People' }).click()
  await expect(page.getByRole('option', { name: 'Liam Chen' })).toBeVisible()
  await expect(page.getByRole('option', { name: 'Noor Haddad' })).toHaveCount(0)
  await page.getByRole('option', { name: member.name }).click()
  await closePicker(page)
  const departments = dialog.getByRole('combobox', { name: 'Departments' })
  await departments.click()
  await page.getByRole('combobox', { name: 'Search departments' }).fill('duct')
  await page.getByRole('option', { name: design.name }).click()
  await closePicker(page)
  await expect(departments).toContainText(design.name)
  await expect(dialog).not.toContainText(design.id)
  expect(searches).toEqual([{ search: 'duct' }])
  await button(dialog, 'Create group').click()
  await expect(dialog).toHaveCount(0)
  await expect(open).toBeFocused()
  expect(state.created).toEqual([
    { name: initial.name, memberIds: ['maya'], departmentIds: [design.id] },
  ])
  const group = row(page, initial.name)
  await expect(group).toContainText('2 people')
  await expect(group).toContainText(design.name)
  await expect(group).not.toContainText(design.id)
}

async function openReviewers(page: Page) {
  await page.goto(address, { waitUntil: 'commit' })
  await button(page, 'Edit Reviewers').click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'Edit group' })
  await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue(
    initial.name,
  )
  return dialog
}

async function searchGroups(page: Page) {
  function summary(id: string, name: string) {
    return {
      id,
      name,
      spaceId: 'design',
      revision: 1,
      memberCount: 0,
      active: true,
    }
  }
  const customGroups = Array.from({ length: 10 }, (_, index) =>
    summary('team-' + String(index), 'Team ' + String(index + 1)),
  )
  await page.route(directory, (route) =>
    route.fulfill({
      json: {
        customGroups,
        systemGroups,
        departmentGrantRevision: grants.revision,
      },
    }),
  )
  await page.route(directory + '/*', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1)
    const group = customGroups.find((one) => one.id === id)
    if (!group) throw new Error('Unexpected group')
    return route.fulfill({ json: { ...group, memberIds: [] } })
  })
  await page.goto(address, { waitUntil: 'commit' })
  const search = page.getByRole('searchbox', { name: 'Search groups by name' })
  const rows = page
    .getByRole('list', { name: 'Custom groups' })
    .getByRole('listitem')
  await expect(rows).toHaveCount(10, firstPage)
  await expect(search).toHaveCount(0)

  customGroups.push(summary('writers', 'Writers'))
  await page.reload({ waitUntil: 'commit' })
  await expect(search).toBeVisible(firstPage)
  await expect(rows).toHaveCount(10)
  await expect(button(page, 'Edit Writers')).toHaveCount(0)
  await search.fill('RIT')
  await search.press('Enter')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Writers')
  await expect(row(page, 'Members')).toContainText('2 people')
  await search.press('Escape')
  await button(page, 'Show more groups').click()
  await expect(rows).toHaveCount(11)
  await expect(button(page, 'Edit Writers')).toBeVisible()
}

async function staleGroup(page: Page) {
  const state = await serveGroups(page)
  const dialog = await openReviewers(page)
  const name = dialog.getByRole('textbox', { name: 'Name' })
  await name.fill('Copy reviewers')
  state.current = { ...initial, revision: 4, memberIds: ['maya', 'liam'] }
  const save = button(dialog, 'Save')
  await save.click()
  await expect(dialog).toContainText('We reloaded it and kept your edits.')
  await expect(name).toHaveValue('Copy reviewers')
  await expect(dialog.getByRole('combobox', { name: 'People' })).toContainText(
    'Liam Chen',
  )
  expect(state.reads).toContain(4)
  expect(state.updated).toEqual([{ ...initial, name: 'Copy reviewers' }])
  const reviewed = { ...state.current, name: 'Copy reviewers' }
  await save.click()
  await expect(dialog).toHaveCount(0)
  expect(state.updated).toEqual([
    { ...initial, name: 'Copy reviewers' },
    reviewed,
  ])
  await expect(button(page, 'Edit Copy reviewers')).toBeFocused()
}

async function deactivate(page: Page) {
  const state = await serveGroups(page)
  const cursors: (string | null)[] = []
  const release: (() => void)[] = []
  const secondPage = new Promise<void>((resolve) => {
    release.push(resolve)
  })
  await page.route(
    /\/spaces\/design\/permission-groups\/reviewers\/usage(?:\?|$)/,
    async (route) => {
      const cursor = new URL(route.request().url()).searchParams.get('cursor')
      cursors.push(cursor)
      const group = { groupId: 'reviewers', active: true }
      if (cursor === null) {
        await route.fulfill({
          json: { ...group, items: [], nextCursor: 'next/page+2' },
        })
        return
      }
      await secondPage
      await route.fulfill({
        json: {
          ...group,
          items: [
            {
              kind: 'project',
              id: 'apollo',
              name: 'Apollo',
              state: 'published',
              revision: 7,
              references: [
                {
                  typeId: 'story',
                  typeName: 'Story',
                  targetKind: 'field',
                  targetId: 'reports',
                  targetName: 'Reports',
                  permission: 'field_write',
                },
              ],
            },
          ],
        },
      })
    },
  )
  const dialog = await openReviewers(page)
  await dialog.getByRole('checkbox', { name: 'Active', exact: true }).uncheck()
  const save = button(dialog, 'Save')
  await expect.poll(() => cursors).toEqual([null, 'next/page+2'])
  await expect(save).toBeDisabled()
  for (const answer of release) answer()
  for (const text of ['Apollo', 'Reports', 'Edit field'])
    await expect(dialog).toContainText(text)
  await save.click()
  const question = page.getByRole('alertdialog', {
    name: 'Deactivate Reviewers?',
  })
  await expect(question).toBeVisible()
  expect(state.updated).toEqual([])
  await button(question, 'Deactivate').click()
  await expect(question).toHaveCount(0)
  await expect(dialog).toHaveCount(0)
  await expect(row(page, initial.name)).toContainText('Inactive')
  expect(state.updated).toEqual([{ ...initial, active: false }])
}

async function lastAdmin(page: Page) {
  await serveGroups(page, false)
  const sent: (typeof grants)[] = []
  await page.route(space + 'system-user-group-departments', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ json: grants })
      return
    }
    expect(request.method()).toBe('PUT')
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    sent.push(request.postDataJSON() as typeof grants)
    await route.fulfill({
      status: 409,
      json: { code: 'last_space_admin', message: '' },
    })
  })
  await page.goto(address, { waitUntil: 'commit' })
  await expect(row(page, 'Administrators')).toContainText(
    leadership.name,
    firstPage,
  )
  await button(page, 'Edit departments').click()
  const dialog = page.getByRole('dialog', { name: 'Edit departments' })
  const admins = dialog.getByRole('combobox', { name: 'Administrators' })
  await expect(admins).toContainText(leadership.name)
  await admins.click()
  await page
    .getByRole('combobox', { name: 'Search departments' })
    .press('Backspace')
  await closePicker(page)
  await expect(admins).not.toContainText(leadership.name)
  await button(dialog, 'Save').click()
  await expect(dialog.getByRole('alert')).toContainText(
    'Keep at least one active administrator in this space.',
  )
  expect(sent).toEqual([{ ...grants, adminDepartmentIds: [] }])
  await expect(dialog.getByRole('combobox', { name: 'Members' })).toContainText(
    design.name,
  )
  await button(dialog, 'Cancel').click()
  await expect(row(page, 'Administrators')).toContainText(leadership.name)
}

async function projectRule(page: Page) {
  const state = await serveDefinition(page)
  state.permissionGroups = [
    {
      id: 'reviewers',
      name: 'Reviewers',
      spaceId: 'design',
      active: true,
      revision: 3,
    },
    { id: 'former', name: 'Former leads', active: false, revision: 8 },
  ]
  const story = state.draft.types[0]
  if (!story) throw new Error('Missing story type')
  story.actionPolicy = { create: { groupIds: ['gone', 'former'] } }
  await page.goto('/s/design/p/apollo/settings?section=actions', {
    waitUntil: 'commit',
  })
  await button(page, 'Edit “Story”').click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'Actions on “Story”' })
  const groups = dialog.getByRole('combobox', {
    name: 'Groups for “Make new items”',
  })
  await expect(groups).toContainText('Removed group')
  await expect(groups).toContainText('Former leads (inactive)')
  await groups.click()
  await page.getByRole('option', { name: 'Reviewers' }).click()
  await closePicker(page)
  await button(dialog, 'Save').click()
  await expect(dialog).toHaveCount(0)
  expect(state.draft.types[0]?.actionPolicy).toEqual({
    create: { groupIds: ['gone', 'former', 'reviewers'] },
  })
}

async function memberAccess(page: Page) {
  const calls: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/open/v1/spaces/studio/') && path.includes('group'))
      calls.push(path)
  })
  await page.goto('/s/studio', { waitUntil: 'commit' })
  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  await expect(sidebar.getByRole('link', { name: 'Members' })).toBeVisible(
    firstPage,
  )
  await expect(sidebar.getByRole('link', { name: 'Groups' })).toHaveCount(0)
  await page.goto('/s/studio/groups', { waitUntil: 'commit' })
  const main = page.getByRole('main')
  await expect(main).toContainText(
    'Only space administrators can manage groups',
    firstPage,
  )
  await expect(button(main, 'New group')).toHaveCount(0)
  await expect(button(main, 'Edit departments')).toHaveCount(0)
  expect(calls).toEqual([])
}

export const groupFlows = [
  [
    'a space administrator creates a group by searching for a department',
    'admin',
    createGroup,
  ],
  [
    'group search starts above ten and finds names beyond the first page',
    'admin',
    searchGroups,
  ],
  [
    'a stale group keeps edits and reads the latest membership',
    'admin',
    staleGroup,
  ],
  ['deactivation waits for all references and asks once', 'admin', deactivate],
  [
    'system departments share one revision and keep the last administrator',
    'admin',
    lastAdmin,
  ],
  [
    'a project rule keeps missing and inactive groups alongside a new group',
    'admin',
    projectRule,
  ],
  [
    'a space member cannot manage groups even by address',
    'admin',
    memberAccess,
  ],
] as const
