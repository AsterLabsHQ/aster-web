import { expect, type Page, type Route } from '@playwright/test'
import { member, noContent, sessionPath } from './session'

const preferencesPath = '/open/v1/me/notification-preferences'
const devicesPath = '/open/v1/me/sessions'
const linksPath = '/open/v1/me/identity-links'
const security = '/settings?section=security'
const connectionId = 'bd6b6abb-9f4c-4930-b878-b31b7ad9c93b'
const provider = 'https://login.example.test/start'
const signedInAt = new Date(Date.now() - 60_000).toISOString()
const current = {
  id: '6943bb17-d188-4232-b7b2-df0b67d6978c',
  signedInAt,
  expiresAt: member.expiresAt,
  method: 'password',
  current: true,
}
const methods = {
  password: true,
  tenantName: 'Orbit Labs',
  connections: [{ id: connectionId, name: 'Orbit' }],
}

function write(route: Route, method: string) {
  const request = route.request()
  expect(request.method()).toBe(method)
  expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
  expect(request.headers()['idempotency-key']).toBeUndefined()
  return request
}

async function preferences(page: Page) {
  const hidden = ['private-project']
  const email = {
    mode: 'instant',
    kinds: ['comment_mention'],
    timeZone: 'Asia/Shanghai',
    dailyHour: 8,
    address: 'm***@example.test',
  }
  let stored = {
    revision: 3,
    mutedKinds: ['work_item_due'],
    mutedProjectIds: hidden,
    email,
  }
  const sent: unknown[] = []
  await page.route(preferencesPath, async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: stored })
      return
    }
    sent.push(write(route, 'PUT').postDataJSON())
    if (sent.length === 1) {
      stored = {
        ...stored,
        revision: 4,
        mutedKinds: ['work_item_due', 'work_item_assigned'],
      }
      await route.fulfill({ json: stored })
    } else {
      await route.fulfill({
        status: 403,
        json: { code: 'forbidden', message: '' },
      })
    }
  })
  await page.goto('/', { waitUntil: 'commit' })
  const account = page.getByRole('button', { name: member.name })
  await account.click({ timeout: 20_000 })
  await page.getByRole('menuitem', { name: 'Personal settings' }).click()
  await expect(page).toHaveURL('/settings')
  const assigned = page.getByRole('switch', { name: 'Work item assignments' })
  await expect(assigned).toBeChecked({ timeout: 20_000 })
  const mentions = page.getByRole('switch', { name: 'Mentions', exact: true })
  await expect(mentions).toBeChecked()
  await expect(mentions).toBeDisabled()
  await assigned.click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await expect(assigned).not.toBeChecked()
  await assigned.click()
  await expect(page.getByRole('alert')).toHaveText(
    'Your organization doesn’t allow this change.',
  )
  await expect(assigned).not.toBeChecked()
  expect(sent).toEqual([
    {
      expectedRevision: 3,
      mutedKinds: stored.mutedKinds,
      mutedProjectIds: hidden,
    },
    {
      expectedRevision: 4,
      mutedKinds: ['work_item_due'],
      mutedProjectIds: hidden,
    },
  ])
  await page.getByRole('link', { name: 'Appearance' }).click()
  await page.getByRole('switch', { name: 'Dark mode' }).click()
  await account.click()
  await expect(
    page.getByRole('menuitemcheckbox', { name: 'Dark mode' }),
  ).toBeChecked()
  await page.getByRole('menuitemcheckbox', { name: 'Compact' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('switch', { name: 'Compact' })).toBeChecked()
  // This browser shows the same the next time.
  await page.reload()
  await expect(page.getByRole('switch', { name: 'Compact' })).toBeChecked()
  await expect(page.getByRole('switch', { name: 'Dark mode' })).toBeChecked()
  await expect(page.locator('[data-theme]').first()).toHaveAttribute(
    'data-theme',
    'dark',
  )
}

export async function serveSecurity(page: Page) {
  await page.route(preferencesPath, (route) =>
    route.fulfill({
      json: {
        revision: 0,
        mutedKinds: [],
        mutedProjectIds: [],
        email: { mode: 'off', kinds: [], dailyHour: 9, timeZone: 'UTC' },
      },
    }),
  )
  await page.route(devicesPath, (route) =>
    route.fulfill({ json: { items: [current] } }),
  )
  await page.route('/open/v1/auth/methods', (route) =>
    route.fulfill({ json: methods }),
  )
  await page.route(linksPath, (route) => route.fulfill({ json: { items: [] } }))
}

async function confirm(page: Page, title: string, label: string) {
  const dialog = page.getByRole('alertdialog', { name: title, exact: true })
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await dialog.getByRole('button', { name: label, exact: true }).click()
}

async function devices(page: Page) {
  await serveSecurity(page)
  const other = (id: string, minutes: number) => ({
    ...current,
    current: false,
    id,
    signedInAt: new Date(Date.now() - minutes * 60_000).toISOString(),
  })
  const first = other('db7f613a-181f-4e1e-ade5-b9692c1ad00f', 4)
  const second = other('c2eb5e0c-4a6a-48f9-ad58-8da060daedc7', 8)
  let items = [
    current,
    first,
    second,
    other('4bc4cf63-93ee-45a7-8687-b12b924dfbd6', 12),
  ]
  await page.route(devicesPath, (route) => route.fulfill({ json: { items } }))
  const ended: string[] = []
  await page.route(devicesPath + '/*', async (route) => {
    const request = write(route, 'DELETE')
    expect(request.postData()).toBeNull()
    const id = new URL(request.url()).pathname.slice(devicesPath.length + 1)
    ended.push(id)
    items = items.filter((item) => item.id !== id)
    if (id === second.id)
      await route.fulfill({
        status: 404,
        json: { code: 'member_session_not_found', message: '' },
      })
    else await noContent(route)
  })
  await page.route(devicesPath + ':end-others', async (route) => {
    expect(write(route, 'POST').postData()).toBeNull()
    ended.push('others')
    items = [current]
    await noContent(route)
  })
  await page.goto(security, { waitUntil: 'commit' })
  const rows = page
    .getByRole('list', { name: 'Signed-in devices' })
    .getByRole('listitem')
  await expect(rows).toHaveCount(4, { timeout: 20_000 })
  await expect(rows.first()).toContainText('This device')
  await expect(
    rows.first().getByRole('button', { name: /^Sign out device signed in / }),
  ).toHaveCount(0)
  await expect(
    rows.first().getByRole('button', { name: 'Sign out all other devices' }),
  ).toBeVisible()
  const one = rows
    .nth(1)
    .getByRole('button', { name: /^Sign out device signed in / })
  await one.press('Enter')
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Cancel' })
    .click()
  await expect(one).toBeFocused()
  expect(ended).toEqual([])
  for (const left of [3, 2]) {
    await one.click()
    await confirm(page, 'Sign out this device?', 'Sign out')
    await expect(rows).toHaveCount(left)
    await expect(page.getByRole('alert')).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'Sign out all other devices' }).click()
  await confirm(page, 'Sign out all other devices?', 'Sign out')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('This device')
  await expect(
    page.getByRole('list', { name: 'Signed-in devices' }),
  ).toBeFocused()
  expect(ended).toEqual([first.id, second.id, 'others'])
}

async function services(page: Page) {
  await serveSecurity(page)
  let linked = false
  const requests: string[] = []
  await page.route(linksPath, async (route) => {
    if (route.request().method() === 'GET') {
      const link = {
        connectionId,
        connectionName: 'Orbit',
        linkedAt: signedInAt,
      }
      await route.fulfill({ json: { items: linked ? [link] : [] } })
      return
    }
    expect(write(route, 'POST').postDataJSON()).toEqual({ connectionId })
    requests.push('connect')
    await route.fulfill({
      json: {
        url: provider,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      },
    })
  })
  await page.route(linksPath + '/' + connectionId, async (route) => {
    expect(write(route, 'DELETE').postData()).toBeNull()
    requests.push('disconnect')
    linked = false
    await noContent(route)
  })
  await page.goto(security, { waitUntil: 'commit' })
  const callback = new URL('/?connection=link', page.url()).href
  await page.route(provider, async (route) => {
    expect(route.request().isNavigationRequest()).toBe(true)
    linked = true
    // Playwright cannot answer with a redirect in WebKit.
    await route.fulfill({
      contentType: 'text/html',
      body: `<meta http-equiv="refresh" content="0;url=${callback}">`,
    })
  })
  const connect = page.getByRole('button', {
    name: 'Connect Orbit',
    exact: true,
  })
  await connect.click({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Disconnect Orbit' }).click()
  await expect(page).toHaveURL(security)
  await confirm(page, 'Disconnect Orbit?', 'Disconnect')
  await expect(connect).toBeVisible()
  expect(requests).toEqual(['connect', 'disconnect'])
}

async function lastMethod(page: Page) {
  await serveSecurity(page)
  await page.route(sessionPath, (route) =>
    route.fulfill({ json: { ...member, canChangePassword: false } }),
  )
  await page.route(devicesPath, (route) =>
    route.fulfill({
      json: { items: [{ ...current, method: 'connection' }] },
    }),
  )
  await page.route('/open/v1/auth/methods', (route) =>
    route.fulfill({ json: { ...methods, password: false } }),
  )
  await page.route(linksPath, (route) =>
    route.fulfill({
      json: {
        items: [
          { connectionId, connectionName: 'Orbit', linkedAt: signedInAt },
        ],
      },
    }),
  )
  await page.route(linksPath + '/' + connectionId, (route) => {
    write(route, 'DELETE')
    return route.fulfill({
      status: 409,
      json: { code: 'last_sign_in_method', message: '' },
    })
  })
  await page.goto('/?signInError=identity_already_linked', {
    waitUntil: 'commit',
  })
  await expect(page.getByRole('alert')).toHaveText(
    'This account is already connected.',
    { timeout: 20_000 },
  )
  await expect(page).toHaveURL(security)
  await expect(
    page.getByRole('list', { name: 'Signed-in devices' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Change password' }),
  ).toHaveCount(0)
  const disconnect = page.getByRole('button', { name: 'Disconnect Orbit' })
  await disconnect.click()
  await confirm(page, 'Disconnect Orbit?', 'Disconnect')
  await expect(page.getByRole('alertdialog').getByRole('alert')).toHaveText(
    'This is your last sign-in method. Add another way to sign in first.',
  )
  await page.keyboard.press('Escape')
  await expect(disconnect).toBeFocused()
}

async function renewal(page: Page) {
  const start = Date.parse('2026-12-26T12:00:00Z')
  const hour = 3_600_000
  // The page needs a running clock until it is there. Opening it counts as activity for five minutes.
  await page.clock.install({ time: new Date(start - 180_000) })
  let expiresAt = new Date(start + 4 * hour + 60_000).toISOString()
  const session = () => ({
    ...member,
    expiresAt,
    renewableUntil: new Date(start + 6 * 24 * hour).toISOString(),
  })
  await page.route(sessionPath, (route) => route.fulfill({ json: session() }))
  let renewals = 0
  await page.route(sessionPath + ':renew', (route) => {
    expect(write(route, 'POST').postData()).toBeNull()
    renewals++
    expiresAt = new Date(start + 60_001 + 8 * hour).toISOString()
    return route.fulfill({ json: session() })
  })
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.getByRole('heading', { name: 'Spaces' })).toBeVisible({
    timeout: 20_000,
  })
  await page.clock.pauseAt(new Date(start))
  await page.clock.runFor(60_000)
  expect(renewals).toBe(0)
  await page.clock.runFor(1)
  await expect.poll(() => renewals).toBe(1)
  await page.clock.runFor(60_000)
  await expect(page.getByRole('heading', { name: 'Spaces' })).toBeVisible()
  expect(renewals).toBe(1)
}

export const accountFlows = [
  [
    'personal notifications save and roll back a refused edit',
    'editor',
    preferences,
  ],
  ['a member ends one session and all other sessions', 'editor', devices],
  [
    'a member connects a sign-in service and disconnects it',
    'editor',
    services,
  ],
  [
    'the last sign-in method stays connected after a refusal',
    'editor',
    lastMethod,
  ],
  ['an active session renews before it expires', 'editor', renewal],
] as const
