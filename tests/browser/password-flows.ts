import { expect, type Page } from '@playwright/test'
import { serveSecurity } from './account-flows'
import { member, noContent, sessionPath } from './session'

// WebKit can need longer for the first page of a new browser on a busy machine.
const firstPage = { timeout: 20_000 }

const avatar = (page: Page) =>
  page.getByRole('button', { name: member.name, exact: true })
const trigger = (page: Page) =>
  page
    .getByRole('main')
    .getByRole('button', { name: 'Change password', exact: true })
const dialog = (page: Page) =>
  page.getByRole('dialog', { name: 'Change password' })
const currentField = (page: Page) =>
  dialog(page).getByLabel('Current password', { exact: true })
const nextField = (page: Page) =>
  dialog(page).getByLabel('New password', { exact: true })
const submit = (page: Page) =>
  dialog(page).getByRole('button', { name: 'Change password', exact: true })
const toast = (page: Page) => page.locator('[data-toast]')

async function openDialog(page: Page) {
  await trigger(page).click(firstPage)
  await expect(currentField(page)).toBeFocused(firstPage)
}

async function changes(page: Page) {
  const seen: { currentPassword: string; newPassword: string }[] = []
  await page.route('/open/v1/me/password', async (route) => {
    const request = route.request()
    expect(request.method()).toBe('PUT')
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    const body = request.postDataJSON() as {
      currentPassword: string
      newPassword: string
    }
    seen.push(body)
    if (body.currentPassword === 'correct horse') await noContent(route)
    else
      await route.fulfill({
        status: 403,
        json: { code: 'invalid_current_password', message: '' },
      })
  })

  await serveSecurity(page)
  await page.goto('/', { waitUntil: 'commit' })
  await avatar(page).click(firstPage)
  await page.getByRole('menuitem', { name: 'Personal settings' }).click()
  await page.getByRole('link', { name: 'Sign-in and security' }).click()
  await expect(page).toHaveURL('/settings?section=security')
  await openDialog(page)
  const account = dialog(page).locator('form input[name=username]')
  await expect(account).toHaveValue(member.login)
  await expect(account).toHaveAttribute('autocomplete', 'username')
  await expect(account).toBeHidden()
  await expect(currentField(page)).toHaveAttribute(
    'autocomplete',
    'current-password',
  )
  await expect(nextField(page)).toHaveAttribute('autocomplete', 'new-password')

  // Closing throws away what was typed, and hides it the next time.
  await currentField(page).fill('correct horse')
  await dialog(page)
    .getByRole('button', { name: 'Show password' })
    .first()
    .click()
  await expect(currentField(page)).toHaveAttribute('type', 'text')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await openDialog(page)
  await expect(currentField(page)).toHaveValue('')
  await expect(currentField(page)).toHaveAttribute('type', 'password')

  // Nothing goes out before both fields can be right.
  await page.keyboard.press('Enter')
  await expect(currentField(page)).toHaveAccessibleDescription(
    'Enter your current password',
  )
  await currentField(page).fill('battery staple')
  await nextField(page).fill('battery staple')
  await page.keyboard.press('Enter')
  await expect(nextField(page)).toBeFocused()
  await expect(nextField(page)).toHaveAccessibleDescription(
    'Choose a password different from your current one',
  )
  expect(seen).toHaveLength(0)

  await currentField(page).fill('wrong password')
  await nextField(page).fill('battery staple')
  await submit(page).click()
  await expect(currentField(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(currentField(page)).toHaveAccessibleDescription(
    'The current password is not correct. Check it and try again.',
  )
  await expect(currentField(page)).toBeFocused()
  await expect(currentField(page)).toHaveValue('wrong password')
  await expect(nextField(page)).toHaveValue('battery staple')

  // The field stays quiet while somebody writes it again.
  await currentField(page).fill('')
  await expect(currentField(page)).toHaveAttribute('aria-invalid', 'false')
  await currentField(page).fill('correct horse')
  await page.route(sessionPath, (route) =>
    route.fulfill({
      json: { ...member, login: undefined, csrfToken: 'replacement' },
    }),
  )
  await submit(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(trigger(page)).toBeFocused()
  await expect(toast(page)).toContainText('Password changed')
  await expect(toast(page)).toContainText('Other devices have been signed out.')
  expect(seen).toEqual([
    { currentPassword: 'wrong password', newPassword: 'battery staple' },
    { currentPassword: 'correct horse', newPassword: 'battery staple' },
  ])

  await openDialog(page)
  await expect(account).toHaveCount(0)
  await expect(currentField(page)).toHaveValue('')
  await expect(nextField(page)).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(trigger(page)).toBeFocused()
}

export const passwordFlows = [
  ['a member changes the password from personal settings', 'editor', changes],
] as const
