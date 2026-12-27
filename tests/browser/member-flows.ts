import { expect, type Locator, type Page } from '@playwright/test'
import { member as me, noContent, spaces } from './session'

type Person = {
  id: string
  name: string
  role: string
  kind: 'human' | 'agent'
  disabled: boolean
}
const maya: Person = {
  id: me.memberId,
  name: me.name,
  role: 'admin',
  kind: 'human',
  disabled: false,
}
const liam: Person = {
  id: 'liam',
  name: 'Liam Chen',
  role: 'editor',
  kind: 'human',
  disabled: false,
}
const noor: Person = {
  id: 'noor',
  name: 'Noor Haddad',
  role: 'viewer',
  kind: 'human',
  disabled: true,
}
const others = [
  { id: 'omar', name: 'Omar Diaz', kind: 'human' },
  { id: 'rosa', name: 'Rosa Lind', kind: 'human' },
] as const
// WebKit can need longer for the first page of a new browser on a busy machine.
const firstPage = { timeout: 20_000 }

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const row = (page: Page, name: string) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: name })

// Keeps the members of one place, and refuses a change that `refusals` names.
async function serveMembers(page: Page, place: string, people: Person[]) {
  let list = [...people]
  const sent: string[] = []
  const refusals = new Map<string, { status: number; code: string }>()
  // They are also in through a department.
  const staying = new Set<string>()
  // The server answers a change only after this.
  const wait: { until?: Promise<void> } = {}
  await page.route(place + '/members', (route) =>
    route.fulfill({ json: { items: list } }),
  )
  await page.route(place + '/member-candidates', (route) =>
    route.fulfill({
      json: {
        items: others.filter(({ id }) => list.every((one) => one.id !== id)),
      },
    }),
  )
  await page.route(place + '/members/*', async (route) => {
    const request = route.request()
    expect(request.headers()['x-csrf-token']).toBe(me.csrfToken)
    const id = new URL(request.url()).pathname.split('/').at(-1) ?? ''
    const removes = request.method() === 'DELETE'
    const { role = '' } = removes
      ? {}
      : (request.postDataJSON() as { role: string })
    const change = [removes ? 'remove' : 'set', id, role].join(' ').trim()
    sent.push(change)
    await wait.until
    const refusal = refusals.get(change)
    refusals.delete(change)
    if (refusal) {
      const { status, code } = refusal
      await route.fulfill({ status, json: { code, message: '' } })
      return
    }
    if (removes) {
      if (!staying.has(id)) list = list.filter((one) => one.id !== id)
      await noContent(route)
      return
    }
    const known = [...list, ...others].find((one) => one.id === id)
    if (!known) throw new Error('Unknown member')
    const next = { disabled: false, ...known, role }
    list = list.some((one) => one.id === id)
      ? list.map((one) => (one.id === id ? next : one))
      : [...list, next]
    await route.fulfill({ json: next })
  })
  return { sent, refusals, staying, wait }
}

async function chooseRole(page: Page, name: string, role: string) {
  // The name also says the role that is chosen.
  await page.getByRole('button', { name: 'Role of ' + name }).click()
  await page.getByRole('menuitemradio', { name: role, exact: true }).click()
  await expect(page.getByRole('menu')).toHaveCount(0)
}

async function manage(page: Page) {
  const actions = (name: string) => button(page, 'Actions for ' + name)
  async function remove(name: string) {
    await actions(name).click()
    await page.getByRole('menuitem', { name: 'Remove', exact: true }).click()
  }
  const place = '/open/v1/projects/apollo'
  const { sent, refusals, staying, wait } = await serveMembers(page, place, [
    maya,
    liam,
    noor,
  ])
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await button(page, 'Members').click(firstPage)
  await expect(page).toHaveURL('/s/design/p/apollo/members')
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Members of Apollo',
    firstPage,
  )
  await expect(row(page, me.name)).toContainText('You')
  await expect(row(page, noor.name)).toContainText('Access disabled')

  // Two changes at once. Both show at once, and go out one after the other.
  const waiting: (() => void)[] = []
  wait.until = new Promise((resolve) => {
    waiting.push(resolve)
  })
  await chooseRole(page, liam.name, 'Viewer')
  await chooseRole(page, noor.name, 'Editor')
  for (const [name, role] of [
    [liam.name, 'Viewer'],
    [noor.name, 'Editor'],
  ] as const) {
    await expect(row(page, name)).toContainText(role)
    await expect(row(page, name)).toContainText('Saving')
    await expect(actions(name)).toBeDisabled()
  }
  expect(sent).toEqual(['set liam viewer'])
  for (const answer of waiting) answer()
  for (const [name, role] of [
    [liam.name, 'Viewer'],
    [noor.name, 'Editor'],
  ] as const) {
    await expect(row(page, name)).not.toContainText('Saving')
    await expect(row(page, name)).toContainText(role)
  }
  expect(sent.splice(0)).toEqual(['set liam viewer', 'set noor editor'])
  await expect(row(page, noor.name)).toContainText('Access disabled')

  // Somebody with open work stays, and the row says why.
  refusals.set('remove liam', { status: 409, code: 'member_has_assignments' })
  const question = page.getByRole('alertdialog', { name: 'Remove Liam Chen?' })
  await remove(liam.name)
  await button(question, 'Cancel').click()
  await expect(question).toHaveCount(0)
  await expect(actions(liam.name)).toBeFocused()
  expect(sent).toHaveLength(0)
  await remove(liam.name)
  await button(question, 'Remove').click()
  const offer = page.getByRole('alertdialog', {
    name: 'Hand over Liam Chen’s work?',
  })
  await expect(offer).toContainText('only eligible owner of an active node')
  await button(offer, 'Cancel').click()
  await expect(actions(liam.name)).toBeFocused()
  expect(sent).toEqual(['remove liam'])
  await expect(row(page, liam.name).getByRole('alert')).toHaveText(
    'An item assignment or an active node with no other eligible owner blocked removal.',
  )
  await remove(liam.name)
  await button(question, 'Remove').click()
  await expect(row(page, liam.name)).toHaveCount(0)
  await expect(actions(noor.name)).toBeFocused()

  // The last one who matches the search.
  const main = page.getByRole('main')
  await page.getByRole('searchbox', { name: 'Search people' }).fill('noor')
  await expect(main.getByRole('listitem')).toHaveCount(1)
  staying.add('noor')
  const noors = page.getByRole('alertdialog', { name: 'Remove Noor Haddad?' })
  await remove(noor.name)
  await button(noors, 'Remove').click()
  await expect(row(page, noor.name).getByRole('alert')).toHaveText(
    'Still a member through a department.',
  )
  await expect(actions(noor.name)).toBeFocused()
  staying.clear()
  await remove(noor.name)
  await button(noors, 'Remove').click()
  await expect(main).toContainText('No matches')
  await expect(main.getByRole('region', { name: 'Members' })).toBeFocused()
}

async function add(page: Page) {
  const place = '/open/v1/projects/apollo'
  const { sent, refusals } = await serveMembers(page, place, [maya, liam])
  await page.goto('/s/design/p/apollo/members', { waitUntil: 'commit' })
  await button(page, 'Add members').click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'Add members' })
  const people = dialog.getByRole('combobox', { name: 'People' })
  await expect(dialog.getByRole('radio', { name: /^Editor/ })).toBeChecked()
  await button(dialog, 'Add').click()
  await expect(dialog).toContainText('Choose at least one person')
  await expect(people).toBeFocused()

  await people.click()
  for (const { name } of others)
    await page.getByRole('option', { name, exact: true }).click()
  await page.keyboard.press('Escape')
  await dialog.getByRole('radio', { name: /^Viewer/ }).click()
  // The first one is in. The second one stays in the form with the reason.
  refusals.set('set rosa viewer', { status: 500, code: 'internal' })
  await button(dialog, 'Add').click()
  await expect(dialog.getByRole('alert')).toHaveText(
    'Rosa Lind was not added. Something went wrong. Try again in a moment.',
  )
  await expect(people).toContainText('Rosa Lind')
  await expect(people).not.toContainText('Omar Diaz')
  await button(dialog, 'Add').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'Add members')).toBeFocused()
  await expect(row(page, 'Rosa Lind')).toContainText('Viewer')
  await expect(row(page, 'Omar Diaz')).toContainText('Viewer')
  expect(sent).toEqual([
    'set omar viewer',
    'set rosa viewer',
    'set rosa viewer',
  ])
}

async function leave(page: Page) {
  const member = { ...liam, role: 'member' }
  const design = '/open/v1/spaces/design'
  const { sent, refusals } = await serveMembers(page, design, [maya, member])
  const studio = await serveMembers(page, '/open/v1/spaces/studio', [
    { ...liam, role: 'admin' },
    maya,
  ])
  // The space also says what this person may do there.
  await page.route('/open/v1/spaces', (route) =>
    route.fulfill({
      json: {
        items: spaces.map((space) =>
          space.id === 'studio'
            ? { ...space, role: studio.sent.length > 0 ? 'member' : 'admin' }
            : space,
        ),
      },
    }),
  )
  await page.goto('/s/design', { waitUntil: 'commit' })
  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  await sidebar.getByRole('link', { name: 'Members' }).click(firstPage)
  await expect(page).toHaveURL('/s/design/members')

  // An administrator does not give up the rights by accident.
  await chooseRole(page, me.name, 'Member')
  refusals.set('set maya member', { status: 409, code: 'last_space_admin' })
  const question = page.getByRole('alertdialog')
  await expect(question).toHaveAccessibleName('Stop managing Design?')
  await button(question, 'Change role').click()
  await expect(row(page, me.name).getByRole('alert')).toHaveText(
    'There must be at least one administrator.',
  )
  await expect(row(page, me.name)).toContainText('Administrator')
  await expect(
    page.getByRole('button', { name: 'Role of ' + me.name }),
  ).toBeFocused()

  await button(page, 'Remove ' + me.name).click()
  await expect(question).toHaveAccessibleName('Leave Design?')
  await button(question, 'Leave').click()
  await expect(page).toHaveURL('/')
  expect(sent).toEqual(['set maya member', 'remove maya'])

  // Without the role the page only shows who belongs to the space.
  await page.goto('/s/studio/members', { waitUntil: 'commit' })
  await expect(button(page, 'Remove Liam Chen')).toHaveCount(1, firstPage)
  await chooseRole(page, me.name, 'Member')
  await button(question, 'Change role').click()
  await expect(button(page, 'Add members')).toHaveCount(0)
  await expect(button(page, 'Remove Liam Chen')).toHaveCount(0)
  const members = page.getByRole('list', { name: 'Members' })
  await expect(members.getByRole('listitem')).toHaveCount(2)
  await expect(members).toBeFocused()
}

export const memberFlows = [
  ['an administrator changes and removes members', 'admin', manage],
  ['adding members goes on after a refusal', 'admin', add],
  ['the last administrator stays and others leave', 'editor', leave],
] as const
