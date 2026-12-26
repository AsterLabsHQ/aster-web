import { expect, type Page } from '@playwright/test'

export const entryPictures = [
  'start',
  'refused',
  'invitation',
  'gone',
  'narrow',
] as const
type Story =
  | 'sign-in'
  | 'organization'
  | 'invitation'
  | 'invitation-gone'
  | 'invitation-failed'
  | 'invitation-limited'
  | 'invitation-loading'

// Each story starts with the focus in its first field.
const account = (page: Page) => page.locator('input[name=username]')
const password = (page: Page) => page.locator('input[name$=password]')
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const heading = (page: Page) => page.getByRole('heading', { level: 1 })

async function open(
  page: Page,
  book: string,
  story: Story,
  theme = 'light',
  density = 'comfortable',
  locale = 'en',
) {
  await page.goto(
    book +
      '/iframe.html?viewMode=story&embed=true&autoplay=false&id=pages-entry--' +
      story +
      '&args=theme:' +
      theme +
      ';density:' +
      density +
      ';locale:' +
      locale,
  )
  const scope = page.locator('#storybook-root [data-theme]')
  await scope.waitFor()
  await expect(scope).toHaveAttribute('data-theme', theme)
  await expect(scope).toHaveAttribute('data-density', density)
  await expect(heading(page)).toBeVisible()
  return scope
}

export async function entryPicture(
  page: Page,
  book: string,
  state: (typeof entryPictures)[number],
  theme: string,
  density: string,
  locale: string,
) {
  const narrow = state === 'narrow'
  await page.setViewportSize({ width: narrow ? 360 : 800, height: 600 })
  const story = {
    start: 'sign-in',
    refused: 'sign-in',
    invitation: 'invitation',
    gone: 'invitation-gone',
    narrow: 'organization',
  } as const
  const scope = await open(page, book, story[state], theme, density, locale)
  if (state === 'refused') {
    await account(page).fill('maya.patel')
    await password(page).fill('wrong')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(password(page)).toBeFocused()
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(narrow ? 360 : 800)
  return scope
}

async function signing(page: Page, book: string) {
  await open(page, book, 'sign-in')
  await expect(heading(page)).toHaveText('Sign in to Aster')
  await expect(account(page)).toBeFocused()
  await expect(account(page)).toHaveAttribute('autocomplete', 'username')
  await expect(password(page)).toHaveAttribute(
    'autocomplete',
    'current-password',
  )

  // Empty fields name what is missing, and the first one gets the focus.
  await page.keyboard.press('Enter')
  await expect(account(page)).toHaveAccessibleDescription('Enter your account')
  await expect(password(page)).toHaveAccessibleDescription(
    'Enter your password',
  )
  await expect(account(page)).toBeFocused()
  await page.keyboard.type(' maya.patel ')
  await expect(account(page)).toHaveAttribute('aria-invalid', 'false')
  await page.keyboard.press('Enter')
  await expect(password(page)).toBeFocused()
  await expect(account(page)).toHaveValue('maya.patel')

  await page.keyboard.type('correct horse')
  await button(page, 'Show password').click()
  await password(page).press('Enter')
  await expect(button(page, 'Signing in…')).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await expect(page.getByRole('status')).toHaveText('Signing in…')
  await expect(page.getByRole('alert')).toHaveCount(0)
  // The form keeps what it sends, and the password is hidden again.
  await expect(password(page)).toHaveAttribute('type', 'password')
  await page.keyboard.type('more')
  await expect(password(page)).toHaveValue('correct horse')
}

async function refusing(page: Page, book: string) {
  await open(page, book, 'sign-in')
  const alert = page.getByRole('alert')
  for (const [word, reason] of [
    ['wrong', 'The account or password is not correct.'],
    ['stranger', 'The account or password is not correct.'],
    [
      'address',
      'This address doesn’t belong to an organization. Check the sign-in address.',
    ],
    ['limit', 'Too many attempts. Wait a few minutes, then try again.'],
    [
      'offline',
      'Couldn’t sign in. Check your connection, or try again in a moment.',
    ],
  ] as const) {
    await account(page).fill('maya.patel')
    await password(page).fill(word)
    await button(page, 'Sign in').click()
    await expect(alert).toHaveText(reason)
    await expect(password(page)).toBeFocused()
    await expect(account(page)).toHaveValue('maya.patel')
    await expect(password(page)).toHaveValue(word)
  }
  // An old refusal does not stay beside a new message.
  await password(page).fill('')
  await page.keyboard.press('Enter')
  await expect(password(page)).toHaveAccessibleDescription(
    'Enter your password',
  )
  await expect(page.getByText(/^Couldn’t sign in/)).toHaveCount(0)
}

async function revealing(page: Page, book: string) {
  await open(page, book, 'sign-in')
  await password(page).fill('correct horse')
  await expect(password(page)).toHaveAttribute('type', 'password')
  await button(page, 'Show password').click()
  await expect(password(page)).toHaveAttribute('type', 'text')
  await expect(password(page)).toHaveValue('correct horse')
  await button(page, 'Hide password').click()
  await expect(password(page)).toHaveAttribute('type', 'password')
}

async function inviting(page: Page, book: string) {
  await open(page, book, 'invitation')
  await expect(heading(page)).toHaveText('Welcome, Maya Patel')
  await expect(account(page)).toHaveValue('maya.patel')
  await expect(account(page)).toHaveAttribute('readonly', '')
  await expect(password(page)).toHaveAttribute('autocomplete', 'new-password')
  await expect(password(page)).toBeFocused()
  await expect(password(page)).toHaveAccessibleDescription(
    'At least 10 characters',
  )
  await page.keyboard.type('too short')
  await page.keyboard.press('Enter')
  await expect(password(page)).toHaveAccessibleDescription(
    'Use at least 10 characters',
  )
  await expect(password(page)).toBeFocused()

  await password(page).fill('offline-password')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toHaveText(
    'Couldn’t set the password. Check your connection, or try again in a moment.',
  )
  await expect(password(page)).toBeFocused()

  // The invitation can stop working while the person writes.
  await password(page).fill('gone-password')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toContainText(
    'This invitation no longer works',
  )
  await expect(button(page, 'Go to sign-in')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('Sign in to Orbit Labs')
  await expect(account(page)).toBeFocused()
}

async function retrying(page: Page, book: string) {
  await open(page, book, 'invitation-loading')
  await expect(
    page.getByRole('status', { name: 'Opening the invitation' }),
  ).toBeVisible()
  await open(page, book, 'invitation-limited')
  await expect(page.getByRole('alert')).toContainText('Too many attempts')
  await open(page, book, 'invitation-failed')
  await expect(heading(page)).toHaveText('Couldn’t open the invitation')
  await button(page, 'Try again').click()
  await expect(heading(page)).toHaveText('Welcome, Maya Patel')
  await expect(password(page)).toBeFocused()
}

export const entryFlows = { signing, refusing, revealing, inviting, retrying }
