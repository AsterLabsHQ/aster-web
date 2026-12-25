import { expect, type Locator, type Page } from '@playwright/test'
import { member as me, spaces } from './session'

type SettingsState = {
  spaceId: string
  name: string
  iconKey: string
  baseTimeZone: string
  showLateNodes: boolean
  revision: number
}
type SettingsBody = {
  name: string
  iconKey: string
  baseTimeZone: string
  showLateNodes: boolean
  expectedRevision: number
}

const firstPage = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })

async function serveSettings(page: Page) {
  const spaceList: {
    id: string
    name: string
    iconKey?: string
    role: string
  }[] = spaces.map((space) => ({ ...space }))
  let current: SettingsState = {
    spaceId: 'design',
    name: 'Design',
    iconKey: 'shapes',
    baseTimeZone: 'UTC',
    showLateNodes: false,
    revision: 1,
  }
  const sent: SettingsBody[] = []

  await page.route('/open/v1/spaces', (route) =>
    route.fulfill({ json: { items: spaceList } }),
  )
  await page.route('/open/v1/spaces/design/settings', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ json: current })
      return
    }
    expect(request.headers()['x-csrf-token']).toBe(me.csrfToken)
    const body = request.postDataJSON() as SettingsBody
    sent.push(body)
    if (body.expectedRevision !== current.revision) {
      await route.fulfill({
        status: 409,
        json: { code: 'stale_space_settings_revision', message: '' },
      })
      return
    }
    current = {
      spaceId: current.spaceId,
      name: body.name,
      iconKey: body.iconKey,
      baseTimeZone: body.baseTimeZone,
      showLateNodes: body.showLateNodes,
      revision: current.revision + 1,
    }
    const index = spaceList.findIndex((space) => space.id === current.spaceId)
    const existing = spaceList[index]
    if (existing) {
      spaceList[index] = {
        ...existing,
        name: current.name,
        iconKey: current.iconKey,
      }
    }
    await route.fulfill({ json: current })
  })
  return {
    sent,
    // Somebody else saves.
    peer: (update: Partial<SettingsState>) => {
      current = { ...current, ...update, revision: current.revision + 1 }
    },
  }
}

async function saveSettings(page: Page) {
  const { sent } = await serveSettings(page)
  await page.goto('/s/design', { waitUntil: 'commit' })
  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  await sidebar.getByRole('link', { name: 'Settings' }).click(firstPage)
  await expect(page).toHaveURL('/s/design/settings')
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Settings of Design',
    firstPage,
  )

  const main = page.getByRole('main')
  const save = button(main, 'Save')
  await expect(save).toBeDisabled()

  await main.getByRole('textbox', { name: 'Name' }).fill('  Product  ')
  await main.getByRole('radio', { name: 'Rocket' }).click()
  await main.getByRole('combobox', { name: 'Time zone' }).click()
  await page
    .getByRole('combobox', { name: 'Search time zones' })
    .fill('Shanghai')
  await page.getByRole('option', { name: 'Asia/Shanghai (GMT+08:00)' }).click()
  await expect(save).toBeEnabled()

  await save.click()
  await expect(
    page.getByRole('region', { name: 'Notifications' }),
  ).toContainText('Settings of Product saved')
  expect(sent).toEqual([
    {
      name: 'Product',
      iconKey: 'rocket',
      baseTimeZone: 'Asia/Shanghai',
      showLateNodes: false,
      expectedRevision: 1,
    },
  ])
  await expect(sidebar.getByRole('button', { name: /Product/ })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Settings of Product',
  )
  await expect(save).toBeDisabled()
}

async function conflictAndAccess(page: Page) {
  const { sent, peer } = await serveSettings(page)
  await page.goto('/s/design/settings', { waitUntil: 'commit' })
  const main = page.getByRole('main')
  const name = main.getByRole('textbox', { name: 'Name' })
  const save = button(main, 'Save')
  await expect(name).toHaveValue('Design', firstPage)

  await name.fill('Brand')
  peer({
    name: 'Renamed by peer',
    iconKey: 'film',
    // No browser knows this one.
    baseTimeZone: 'Mars/Olympus',
    showLateNodes: true,
  })
  // Coming back to the window reads the settings again. The form does not take them
  // over, because saving would then undo the change of the other person.
  const again = page.waitForResponse('/open/v1/spaces/design/settings')
  await page.evaluate(() => {
    window.dispatchEvent(new Event('visibilitychange'))
  })
  await again
  await name.press('Enter')

  await expect(main.getByRole('alert')).toHaveText(
    'Somebody else just changed the settings. Review them before saving again.',
  )
  await expect(name).toHaveValue('Brand')
  await expect(name).toBeFocused()
  await expect(main.getByRole('radio', { name: 'Film' })).toBeChecked()
  await expect(main.getByRole('combobox', { name: 'Time zone' })).toContainText(
    'Mars/Olympus',
  )
  await expect(
    main.getByRole('switch', { name: 'Mark late nodes' }),
  ).toBeChecked()
  expect(sent).toHaveLength(1)

  await save.click()
  await expect(
    page.getByRole('region', { name: 'Notifications' }),
  ).toContainText('Settings of Brand saved')
  await expect(main.getByRole('alert')).toHaveCount(0)
  await expect(save).toBeDisabled()
  expect(sent).toEqual([
    {
      name: 'Brand',
      iconKey: 'shapes',
      baseTimeZone: 'UTC',
      showLateNodes: false,
      expectedRevision: 1,
    },
    {
      name: 'Brand',
      iconKey: 'film',
      baseTimeZone: 'Mars/Olympus',
      showLateNodes: true,
      expectedRevision: 2,
    },
  ])

  // Non-admins see no sidebar entry and cannot edit settings directly.
  await page.goto('/s/studio', { waitUntil: 'commit' })
  const sidebar = page.getByRole('navigation', { name: 'Space navigation' })
  await expect(sidebar.getByRole('link', { name: 'Members' })).toBeVisible(
    firstPage,
  )
  await expect(sidebar.getByRole('link', { name: 'Settings' })).toHaveCount(0)
  await page.goto('/s/studio/settings', { waitUntil: 'commit' })
  await expect(main).toContainText(
    'Only space administrators can change settings',
    firstPage,
  )
  await expect(button(main, 'Save')).toHaveCount(0)
}

export const settingsFlows = [
  ['an administrator changes space settings', 'admin', saveSettings],
  [
    'stale space settings keep local edits and non-admins have no entry',
    'admin',
    conflictAndAccess,
  ],
] as const
