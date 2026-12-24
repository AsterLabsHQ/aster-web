import { expect, type Page, type Route } from '@playwright/test'
import { member } from './session'

// WebKit adds a content type to an empty answer that a test writes itself.
const noContent = (route: Route) =>
  route.continue({ url: new URL('/no-content', route.request().url()).href })

// WebKit can need longer for the first page of a new browser on a busy machine.
const firstPage = { timeout: 20_000 }

const avatar = (page: Page) =>
  page.getByRole('button', { name: member.name, exact: true })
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
  await avatar(page).click(firstPage)
  await page.getByRole('menuitem', { name: 'Change password' }).click()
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

  await page.goto('/', { waitUntil: 'commit' })
  await openDialog(page)
  await expect(currentField(page)).toHaveAttribute(
    'autocomplete',
    'current-password',
  )
  await expect(nextField(page)).toHaveAttribute('autocomplete', 'new-password')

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

  await currentField(page).fill('correct horse')
  await expect(currentField(page)).toHaveAttribute('aria-invalid', 'false')
  await submit(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(avatar(page)).toBeFocused()
  await expect(toast(page)).toContainText('Password changed')
  await expect(toast(page)).toContainText('Other devices have been signed out.')
  expect(seen).toEqual([
    { currentPassword: 'wrong password', newPassword: 'battery staple' },
    { currentPassword: 'correct horse', newPassword: 'battery staple' },
  ])

  await openDialog(page)
  await expect(currentField(page)).toHaveValue('')
  await expect(nextField(page)).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(avatar(page)).toBeFocused()
}

export const passwordFlows = [
  ['a member changes the password from the account menu', 'editor', changes],
] as const
