import { expect, type Locator, type Page } from '@playwright/test'
import { member, noContent } from './session'

const channels = '/open/v1/spaces/design/notification-channels'
const address = '/s/design/channels'
const firstPage = { timeout: 20_000 }
const base = {
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e90',
  spaceId: 'design',
  kind: 'webhook',
  name: 'Releases',
  revision: 1,
  enabled: true,
  signingConfigured: true,
  endpointHost: 'notify.example',
  createdAt: '2026-06-01T07:00:00Z',
  updatedAt: '2026-06-01T07:00:00Z',
}
const one = channels + '/' + base.id
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const item = (page: Page, name: string) =>
  page.getByRole('menuitem', { name, exact: true })
const stale = {
  status: 409,
  json: { code: 'stale_revision', message: 'raw message' },
}

async function createAndRotate(page: Page) {
  await page.addInitScript(() => {
    let copied = ''
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text: string) => {
          copied = text
          return Promise.resolve()
        },
        readText: () => Promise.resolve(copied),
      },
    })
  })
  const endpoint = 'https://notify.example/private-path'
  let current: typeof base | undefined
  const sent: unknown[] = []
  await page.route(channels, async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ json: { items: current ? [current] : [] } })
      return
    }
    expect(request.method()).toBe('POST')
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    sent.push(request.postDataJSON())
    if (sent.length === 1) {
      await route.fulfill({
        status: 400,
        json: {
          code: 'invalid_notification_channel_endpoint',
          message: 'raw message',
        },
      })
      return
    }
    current = base
    await route.fulfill({
      status: 201,
      json: { channel: base, webhookSecret: 'first' },
    })
  })
  await page.route(one, async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ json: current })
      return
    }
    expect(request.method()).toBe('PATCH')
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    sent.push(request.postDataJSON())
    current = { ...base, revision: 2 }
    await route.fulfill({ json: { channel: current, webhookSecret: 'second' } })
  })
  await page.goto('/s/design', { waitUntil: 'commit' })
  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  await sidebar.getByRole('link', { name: 'Channels' }).click(firstPage)
  await expect(page).toHaveURL(address)
  const open = button(page, 'New channel')
  await open.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'New channel' })
  const name = dialog.getByRole('textbox', { name: 'Name' })
  await expect(name).toBeFocused()
  await expect(name).toBeInViewport()
  await name.fill(' Releases ')
  const url = dialog.getByLabel('Channel address', { exact: true })
  await url.fill('https://private.example/path')
  await button(dialog, 'Create').click()
  await expect(url).toBeFocused()
  await expect(url).toHaveAccessibleDescription(/public HTTPS host/)
  await expect(url).toHaveValue('https://private.example/path')
  await expect(dialog).not.toContainText('raw message')
  await url.fill(endpoint)
  await button(dialog, 'Create').click()
  const issued = page.getByRole('dialog', { name: 'Webhook signing secret' })
  const secret = issued.getByRole('textbox', { name: 'Signing secret' })
  await expect(secret).toHaveValue('first')
  await expect(issued).toContainText('won’t see it again')
  expect(sent[1]).toEqual({
    name: base.name,
    kind: 'webhook',
    endpointUrl: endpoint,
    enabled: true,
  })
  await button(issued, 'Copy').click()
  await expect(button(issued, 'Copied')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'first',
  )
  await button(issued, 'Close').click()
  await expect(open).toBeFocused()
  const list = page.getByRole('list', { name: 'Notification channels' })
  await expect(list).toContainText(base.endpointHost)
  await expect(list).not.toContainText('private-path')
  const actions = button(page, 'Actions for Releases')
  await actions.press('Enter')
  await item(page, 'Rotate secret').click()
  const question = page.getByRole('alertdialog', {
    name: 'Rotate the signing secret for Releases?',
  })
  await expect(button(question, 'Cancel')).toBeFocused()
  expect(sent).toHaveLength(2)
  await button(question, 'Rotate secret').click()
  await expect(secret).toHaveValue('second')
  expect(sent[2]).toEqual({ expectedRevision: 1, rotateWebhookSecret: true })
  await button(issued, 'Close').click()
  await expect(actions).toBeFocused()
  await actions.click()
  await item(page, 'Edit channel').click()
  const edit = page.getByRole('dialog', { name: 'Edit channel' })
  await expect(edit.getByLabel('New address', { exact: true })).toHaveValue('')
  await expect(edit).not.toContainText('private-path')
  await expect(
    page.getByRole('textbox', { name: 'Signing secret' }),
  ).toHaveCount(0)
  await expect(page).toHaveURL(address)
}

async function conflict(page: Page) {
  let current = { ...base, kind: 'feishu_bot' }
  const updates: unknown[] = []
  const deletes: string[] = []
  let deleted = false
  await page.route(channels, (route) =>
    route.fulfill({
      json: { items: deleted ? [] : [current] },
    }),
  )
  await page.route(one, async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ json: current })
      return
    }
    expect(request.method()).toBe('PATCH')
    updates.push(request.postDataJSON())
    if (updates.length === 1) {
      current = { ...current, name: 'Their name', enabled: false, revision: 2 }
      await route.fulfill(stale)
      return
    }
    current = {
      ...current,
      name: 'Our name',
      signingConfigured: false,
      revision: 3,
    }
    await route.fulfill({ json: { channel: current } })
  })
  await page.route(one + '?*', async (route) => {
    const request = route.request()
    expect(request.method()).toBe('DELETE')
    expect(request.postData()).toBeNull()
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    deletes.push(new URL(request.url()).search)
    if (deletes.length === 1) {
      current = { ...current, name: 'Final name', revision: 4 }
      await route.fulfill(stale)
      return
    }
    deleted = true
    await noContent(route)
  })
  await page.goto(address, { waitUntil: 'commit' })
  await button(page, 'Actions for Releases').click(firstPage)
  await expect(item(page, 'Rotate secret')).toHaveCount(0)
  await item(page, 'Edit channel').click()
  const edit = page.getByRole('dialog', { name: 'Edit channel' })
  const name = edit.getByRole('textbox', { name: 'Name' })
  await expect(name).toHaveValue('Releases')
  await name.fill('Our name')
  await edit
    .getByRole('checkbox', {
      name: 'Remove the current secret and turn off signing',
    })
    .check()
  const save = button(edit, 'Save')
  await save.click()
  await expect(edit.getByRole('alert')).toContainText(
    'Someone else changed this channel',
  )
  await expect(
    edit.getByRole('group', { name: 'Current channel settings' }),
  ).toContainText('Their name')
  await expect(name).toHaveValue('Our name')
  await expect(
    edit.getByRole('checkbox', { name: 'Enabled' }),
  ).not.toBeChecked()
  const changes = { name: 'Our name', signingSecret: '' }
  expect(updates).toEqual([{ expectedRevision: 1, ...changes }])
  await save.click()
  const actions = button(page, 'Actions for Our name')
  await expect(actions).toBeFocused()
  expect(updates[1]).toEqual({ expectedRevision: 2, ...changes })
  await actions.click()
  await item(page, 'Delete channel').click()
  const question = page.getByRole('alertdialog')
  await expect(question).toHaveAccessibleName('Delete Our name?')
  const confirm = button(question, 'Delete channel')
  await confirm.click()
  await expect(question).toHaveAccessibleName('Delete Final name?')
  await expect(question.getByRole('alert')).toContainText(
    'Review the current settings',
  )
  expect(deletes).toEqual(['?revision=3'])
  await confirm.click()
  await expect(page.getByRole('main')).toContainText('No channels yet')
  expect(deletes).toEqual(['?revision=3', '?revision=4'])
}

async function memberAccess(page: Page) {
  const calls: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('notification-channels'))
      calls.push(request.url())
  })
  await page.goto('/s/studio/channels', { waitUntil: 'commit' })
  await expect(page.getByRole('main')).toContainText(
    'Only space administrators can manage channels',
    firstPage,
  )
  await expect(page.getByRole('link', { name: 'Channels' })).toHaveCount(0)
  await expect(button(page, 'New channel')).toHaveCount(0)
  expect(calls).toEqual([])
}

export const channelFlows = [
  [
    'a space administrator creates a channel and rotates its one-time secret',
    'admin',
    createAndRotate,
  ],
  [
    'channel edits and deletion require a fresh decision after a conflict',
    'admin',
    conflict,
  ],
  [
    'a space member cannot open channels even by address',
    'admin',
    memberAccess,
  ],
] as const
