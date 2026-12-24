import { expect, type Page, type Route } from '@playwright/test'

export const sessionPath = '/open/v1/auth/session'
export const member = {
  tenantId: 'north',
  memberId: 'maya',
  name: 'Maya Patel',
  tenantAdmin: false,
  expiresAt: '2027-01-01T00:00:00Z',
  csrfToken: 'token-of-maya',
}
export const invitation = {
  tenantName: 'Orbit Labs',
  memberName: 'Maya Patel',
  login: 'maya.patel',
  expiresAt: '2027-01-01T00:00:00Z',
}

export const spaces = [
  { id: 'design', name: 'Design', iconKey: 'shapes' },
  { id: 'studio', name: 'Studio', iconKey: 'film' },
  { id: 'home', name: 'Everyone' },
]
export const projects = [
  { id: 'apollo', name: 'Apollo', spaceId: 'design' },
  { id: 'voyager', name: 'Voyager', spaceId: 'design' },
  { id: 'trailer.v2', name: 'Trailer', spaceId: 'studio' },
]
export const modules = [
  { id: 'story', typeId: 'story', name: 'Story', icon: 'bookmark' },
  { id: 'task', typeId: 'task', name: 'Task', icon: 'list' },
  { id: 'old', typeId: 'old', name: 'Retired', hidden: true },
]

export const types = [
  { id: 'story', name: 'Story', isTask: false },
  { id: 'task', name: 'Task', isTask: true },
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
    '/open/v1/me/notifications/unread-count',
    answer(() => ({ unreadCount: 0 })),
  )
  // Opening an item is reported there.
  await page.route('/open/v1/me/recent-items', async (route) => {
    if (route.request().method() === 'POST')
      await route.fulfill({ status: 204 })
    else await route.fulfill({ json: { items: [] } })
  })
  for (const project of projects)
    await page.route(
      '/open/v1/projects/' + project.id + '/workspace',
      answer(() => ({ project, role, types, modules })),
    )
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
