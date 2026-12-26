import { expect, type Locator, type Page } from '@playwright/test'
import { servePlaces } from './session'

const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const firstPage = { timeout: 20_000 }

async function createSpace(page: Page) {
  const state = await servePlaces(page)
  await page.goto('/', { waitUntil: 'commit' })
  await button(page, 'New space').click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'New space' })
  const name = dialog.getByRole('textbox', { name: 'Name', exact: true })
  await expect(name).toBeFocused(firstPage)

  await page.keyboard.press('Enter')
  await expect(dialog).toContainText('Enter a name')
  await expect(name).toBeFocused()
  // The next opening starts again.
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(button(page, 'New space')).toBeFocused()
  await button(page, 'New space').click()
  await expect(name).toBeFocused()
  await expect(dialog).not.toContainText('Enter a name')
  const error = dialog.getByRole('alert')
  state.refuse = { status: 400, code: 'invalid_name' }
  await name.fill('First name')
  await name.press('Enter')
  await expect(error).toHaveText('This entry isn’t valid')

  // The server made the space, but the first reply never reached the page.
  state.loseSpaceReply = true
  await name.fill('  Operations  ')
  await name.press('Enter')
  await expect(error).toHaveText('Something went wrong. Try again in a moment.')
  await expect(name).toHaveValue('  Operations  ')
  await name.fill('Operations')
  await button(dialog, 'Create').click()

  await expect(dialog).toHaveCount(0)
  await expect(heading(page)).toHaveAccessibleName('Operations')
  expect(new URL(page.url()).pathname).toBe('/s/ops-4')
  // Reading goes on with the new page.
  await expect(page.getByRole('main')).toBeFocused()
  const [rejected, first, retry] = state.spaces
  expect(state.spaces.map(({ name }) => name)).toEqual([
    'First name',
    'Operations',
    'Operations',
  ])
  expect(first?.key).toBeTruthy()
  expect(first?.key).not.toBe(rejected?.key)
  expect(retry?.key).toBe(first?.key)

  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  await sidebar.getByRole('button', { name: /Operations/ }).click()
  await expect(
    page.getByRole('menuitemradio', { name: 'Operations' }),
  ).toBeVisible()
}

async function createProject(page: Page) {
  const state = await servePlaces(page)
  await page.goto('/s/design', { waitUntil: 'commit' })
  await button(page, 'New project').click(firstPage)
  const dialog = page.getByRole('dialog', { name: 'New project' })
  const name = dialog.getByRole('textbox', { name: 'Name', exact: true })
  await expect(name).toBeFocused(firstPage)

  // Built-in templates and this space's template appear; other spaces' templates stay hidden.
  const radios = dialog.getByRole('radio')
  await expect(radios).toHaveCount(4)
  await expect(radios.first()).toBeChecked()
  await expect(dialog.getByText('Design kit')).toBeVisible()
  await expect(dialog.getByText('Studio kit')).toHaveCount(0)
  await expect(dialog.getByText('Blank project')).toBeVisible()
  await expect(
    dialog.getByRole('checkbox', { name: 'Include sample data' }),
  ).toHaveCount(0)

  await name.fill('Nova')
  await dialog.getByRole('radio', { name: /Content/ }).click()
  const sampleData = dialog.getByRole('checkbox', {
    name: 'Include sample data',
  })
  await expect(sampleData).not.toBeChecked()
  await sampleData.click()
  await expect(sampleData).toBeChecked()

  state.refuse = { status: 503, code: 'unavailable' }
  await name.press('Enter')
  await expect(dialog.getByRole('alert')).toHaveText(
    'Something went wrong. Try again in a moment.',
  )
  await expect(name).toBeFocused()
  await expect(name).toHaveValue('Nova')
  await expect(sampleData).toBeChecked()

  // The list of projects cannot be read, and the new one is still there.
  await page.route('/open/v1/projects', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 503, json: { code: '', message: '' } })
      : route.fallback(),
  )
  await button(dialog, 'Create').click()
  await expect(dialog).toHaveCount(0)
  await expect(heading(page)).toHaveAccessibleName('Nova')
  expect(new URL(page.url()).pathname).toBe('/s/design/p/nova-4')
  await expect(page.getByRole('main')).toBeFocused()
  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  await expect(sidebar.getByRole('link', { name: 'Nova' })).toHaveAttribute(
    'aria-current',
    'page',
  )

  expect(state.projects).toHaveLength(2)
  const [first, second] = state.projects
  expect(first?.key).toBeTruthy()
  expect(second?.key).toBe(first?.key)
  expect(second?.body).toEqual({
    name: 'Nova',
    spaceId: 'design',
    templateId: 'content',
    templateRevision: 1,
    includeSampleData: true,
  })
}

export const placeFlows = [
  [
    'creating a space opens it and lists it in the switcher',
    'editor',
    createSpace,
  ],
  [
    'creating a project chooses a template and retries with the same key',
    'editor',
    createProject,
  ],
] as const
