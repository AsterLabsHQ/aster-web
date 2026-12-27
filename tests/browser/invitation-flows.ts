import { expect, type Locator, type Page, type Route } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { serveTeams } from './organization-server'
import { member, noContent, sessionPath } from './session'

type Invitation = components['schemas']['TenantInvitation']
const first = { timeout: 20_000 }
const path = '/open/v1/tenant/invitations'
const address = '/organization?section=invitations'
const alpha = 'alpha@example.test'
const beta = 'beta@example.test'
const one: Invitation = {
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e94',
  target: alpha,
  roleGrants: [],
  invitedBy: { id: member.memberId, name: member.name },
  status: 'pending',
  createdAt: '2026-11-10T14:00:00Z',
  expiresAt: '2026-11-17T14:00:00Z',
}
const two: Invitation = {
  ...one,
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e95',
  target: beta,
}
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const row = (page: Page, target: string) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: target })

function administrator(page: Page) {
  return page.route(sessionPath, (route) =>
    route.fulfill({ json: { ...member, tenantAdmin: true } }),
  )
}

function requestOf(route: Route, method: string) {
  const request = route.request()
  expect(request.method()).toBe(method)
  expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
  expect(request.headers()['idempotency-key']).toBeUndefined()
  return request
}

async function batch(page: Page) {
  await administrator(page)
  await serveTeams(page)
  const bodies: unknown[] = []
  const roleGrants = [
    { projectId: 'apollo', role: 'editor' },
  ] satisfies Invitation['roleGrants']
  const items: Invitation[] = []
  let exposed = false
  page.on('request', (request) => {
    if (decodeURIComponent(request.url()).includes('@example.test'))
      exposed = true
  })
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      if (route.request().method() === 'GET')
        return route.fulfill({ json: { items } })
      bodies.push(requestOf(route, 'POST').postDataJSON())
      if (bodies.length === 1)
        return route.fulfill({
          status: 409,
          json: {
            code: 'already_tenant_member',
            message: 'Server detail',
            details: { target: 'member@example.test' },
          },
        })
      items.push({ ...one, roleGrants }, { ...two, roleGrants })
      await route.fulfill({ status: 201, json: { items } })
    },
  )
  await page.goto('/members', { waitUntil: 'commit' })
  const opener = button(page, 'Invite people')
  await opener.press('Enter', first)
  const form = page.getByRole('dialog', { name: 'Invite people' })
  const emails = form.getByRole('textbox', { name: 'Email addresses' })
  await expect(emails).toBeFocused()
  await expect(emails).toBeInViewport()
  const send = button(form, 'Send invitations')
  const pasted = 'Alpha@example.test, broken\nwrong@@example.test'
  await emails.fill(pasted)
  await send.click()
  await expect(emails).toHaveAccessibleDescription(
    /broken.*wrong@@example.test/,
  )
  await expect(emails).toHaveValue(pasted)
  await expect(emails).toBeFocused()
  expect(bodies).toEqual([])
  const submitted = 'Alpha@example.test; member@example.test'
  await emails.fill(submitted)
  await form.getByRole('combobox', { name: 'Spaces and projects' }).click()
  await page.getByRole('option', { name: /Apollo/ }).click()
  await page.keyboard.press('Escape')
  const role = form.getByRole('combobox', { name: /Role in .*Apollo/ })
  await role.click()
  await page.getByRole('option', { name: 'Editor' }).click()
  await send.click()
  await expect(emails).toHaveAccessibleDescription(
    /member@example.test already belongs/,
  )
  await expect(emails).toHaveValue(submitted)
  await expect(role).toContainText('Editor')
  await expect(form).not.toContainText('Server detail')
  await emails.fill(alpha + '\n' + beta)
  await send.click()
  await expect(page).toHaveURL(address)
  await expect(row(page, alpha)).toContainText('Pending')
  await expect(row(page, beta)).toContainText('Apollo (Editor)')
  expect(bodies).toEqual([
    { targets: [alpha, 'member@example.test'], roleGrants },
    { targets: [alpha, beta], roleGrants },
  ])
  expect(exposed).toBe(false)
}

async function actions(page: Page) {
  await administrator(page)
  let primary = one
  let secondary = two
  let resent = 0
  let withdrawals = 0
  await page.route(
    (url) => url.pathname === path,
    (route) => {
      const cursor = new URL(route.request().url()).searchParams.get('cursor')
      if (cursor !== null) expect(cursor).toBe('another')
      return route.fulfill({
        json:
          cursor === null
            ? { items: [primary], nextCursor: 'another' }
            : { items: [secondary] },
      })
    },
  )
  await page.route(path + '/' + one.id + ':resend', async (route) => {
    requestOf(route, 'POST')
    resent++
    if (resent === 1)
      return route.fulfill({
        status: 429,
        json: {
          code: 'invitation_resend_rate_limited',
          message: 'Server detail',
        },
      })
    primary = { ...primary, expiresAt: '2026-11-20T14:00:00Z' }
    await route.fulfill({ json: primary })
  })
  await page.route(path + '/' + one.id, async (route) => {
    requestOf(route, 'DELETE')
    withdrawals++
    primary = { ...primary, status: 'revoked' }
    await noContent(route)
  })
  await page.route(path + '/' + two.id, async (route) => {
    requestOf(route, 'DELETE')
    withdrawals++
    secondary = { ...secondary, status: 'accepted' }
    await route.fulfill({
      status: 409,
      json: { code: 'invitation_not_open', message: 'Server detail' },
    })
  })
  await page.goto(address, { waitUntil: 'commit' })
  const menu = (name: string) =>
    page.getByRole('menuitem', { name, exact: true })
  const trigger = button(page, 'Invitation actions for ' + alpha)
  await trigger.press('Enter', first)
  await menu('Send again').press('Enter')
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('old link will stop working')
  expect(resent).toBe(0)
  await button(confirm, 'Send again').click()
  await expect(confirm).toContainText('at least one minute')
  await button(confirm, 'Send again').click()
  await expect(trigger).toBeFocused()
  await expect(trigger).toBeInViewport()
  expect(resent).toBe(2)
  await trigger.click()
  await menu('Withdraw').click()
  await button(confirm, 'Cancel').click()
  expect(withdrawals).toBe(0)
  await trigger.click()
  await menu('Withdraw').click()
  await button(confirm, 'Withdraw').click()
  await expect(row(page, alpha)).toContainText('Withdrawn')
  await expect(trigger).toHaveCount(0)
  await button(page, 'Load more').click()
  await button(page, 'Invitation actions for ' + beta).click()
  await menu('Withdraw').click()
  await button(confirm, 'Withdraw').click()
  await expect(confirm).toContainText('Accepted')
  await expect(button(confirm, 'Withdraw')).toBeDisabled()
  await button(confirm, 'Cancel').click()
  await expect(row(page, beta)).toContainText('Accepted')
  await expect(button(page, 'Invite people')).toBeFocused()
  expect(withdrawals).toBe(2)
}

export const invitationFlows = [
  [
    'inviting people keeps the whole list through corrections and a refusal',
    'admin',
    batch,
  ],
  [
    'invitation actions confirm replacement and withdrawal and show a competing decision',
    'admin',
    actions,
  ],
] as const
