import { expect, type Locator, type Page } from '@playwright/test'
import { serveAutomation } from './automation-server'
import { serveApplications } from './organization-server'
import { planningTeams } from './organization-team-flow'
import { member, sessionPath } from './session'

const first = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const open = (page: Page, path = '/organization') =>
  page.goto(path, { waitUntil: 'commit' })
const automation = '/s/design/p/apollo/settings?section=automation'
const installation = (page: Page) =>
  page.getByRole('dialog', { name: 'New application' })
const menu = (page: Page, name: string) =>
  page.getByRole('menuitem', { name, exact: true })

async function restricted(page: Page) {
  const requested: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (
      /^\/open\/v1\/(?:application|planning-team|holiday-calendars|tenant\/(?:organization|invitations|members|work-calendar))/.test(
        path,
      )
    )
      requested.push(path)
  })
  await serveAutomation(page, undefined, false)
  await open(page, automation)
  await expect(
    page.getByText('No application can run rules in this project.'),
  ).toBeVisible(first)
  await expect(
    page.getByRole('link', { name: 'Manage applications' }),
  ).toHaveCount(0)
  await button(page, member.name).click()
  await expect(menu(page, 'Personal settings')).toBeVisible()
  await expect(menu(page, 'Organization')).toHaveCount(0)
  for (const path of [
    '/organization',
    '/organization?section=planning-teams',
    '/organization?section=work-calendar',
    '/organization?section=member-hours',
    '/organization?section=invitations',
  ]) {
    await open(page, path)
    await expect(
      page.getByText(
        'Only organization administrators can open these settings',
      ),
    ).toBeVisible(first)
  }
  expect(requested).toEqual([])
}

async function revoked(page: Page) {
  await serveApplications(page, 'installed')
  await open(page)
  const projects = button(page, 'Projects for Rule runner')
  await expect(projects).toBeVisible(first)
  await expect(page.getByText('0 projects', { exact: true })).toBeVisible()
  await page.route(sessionPath, (route) => route.fulfill({ json: member }))
  await page.route('/open/v1/application-installations/*/projects', (route) =>
    route.fulfill({
      status: 403,
      json: { code: 'tenant_admin_required', message: 'Server detail' },
    }),
  )
  await projects.click()
  await expect(
    page.getByText('Only organization administrators can open these settings'),
  ).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText('Rule runner')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, member.name).click()
  await expect(menu(page, 'Personal settings')).toBeVisible()
  await expect(menu(page, 'Organization')).toHaveCount(0)
}

async function secret(page: Page, value: string) {
  const dialog = page.getByRole('dialog', {
    name: 'Save the secret for Rule runner',
  })
  const secret = dialog.getByRole('textbox', { name: 'Client secret' })
  await expect(secret).toHaveValue(value)
  await expect(page).toHaveURL('/organization')
  await button(dialog, 'Close').click()
  await expect(
    page.getByRole('textbox', { name: 'Client secret' }),
  ).toHaveCount(0)
  expect(
    await page.evaluate(
      (text) =>
        [localStorage, sessionStorage].some((store) =>
          Object.values(store).some(
            (item: unknown) => typeof item === 'string' && item.includes(text),
          ),
        ),
      value,
    ),
  ).toBe(false)
}

async function provision(page: Page) {
  const state = await serveApplications(page, 'new')
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text: string) => {
          if (text !== 'first-access') throw Error('Wrong clipboard value')
          return Promise.resolve()
        },
      },
    })
  })
  await open(page, '/')
  await button(page, member.name).click(first)
  await menu(page, 'Organization').press('Enter')
  await expect(page).toHaveURL('/organization')
  const add = button(page, 'New application')
  await add.press('Enter')
  const form = installation(page)
  const name = form.getByRole('textbox', { name: 'Application name' })
  await expect(name).toBeFocused()
  await expect(name).toBeInViewport()
  await name.fill('  Rule runner  ')
  await expect(form.getByRole('checkbox', { checked: true })).toHaveCount(1)
  await form.getByRole('checkbox', { name: /edit work items/i }).check()
  await form.getByRole('checkbox', { name: /read events/i }).check()
  await button(form, 'Register and install').click()
  const resume = page.getByRole('dialog', { name: /Rule runner/ })
  await expect(resume).toContainText(
    'Registration succeeded. Installation is unfinished.',
  )
  await button(resume, 'Continue installation').click()
  const issued = page.getByRole('dialog', {
    name: 'Save the secret for Rule runner',
  })
  await button(issued, 'Copy').click()
  await expect(button(issued, 'Copied')).toBeVisible()
  await secret(page, 'first-access')
  await expect(add).toBeFocused()
  const scopes = ['work_items:read', 'work_items:write', 'events:read']
  expect(state.created).toEqual([{ name: 'Rule runner', scopes }])
  const install = { applicationId: 'runner', scopes }
  expect(state.installs).toEqual([install, install])
  await expect(page.getByRole('main')).not.toContainText('work_items:')
  const more = button(page, 'More actions for Rule runner')
  await more.click()
  await menu(page, 'Rotate secret').click()
  const question = page.getByRole('alertdialog')
  await expect(question).toContainText(/tokens/i)
  await button(question, 'Rotate secret').click()
  await secret(page, 'next-access')
  await expect(more).toBeFocused()
  await more.click()
  await menu(page, 'Uninstall').click()
  const remove = page.getByRole('dialog')
  await expect(remove).toContainText(/automation rules/i)
  const confirm = button(remove, 'Uninstall')
  await remove.getByRole('textbox', { name: 'Application name' }).fill('Rule')
  await expect(confirm).toBeDisabled()
  await remove
    .getByRole('textbox', { name: 'Application name' })
    .fill('Rule runner')
  await confirm.click()
  const row = page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ hasText: 'Rule runner' })
  await expect(row).toContainText('Revoked')
  await expect(row.getByRole('button')).toHaveCount(0)
  expect(state.revocations).toBe(1)
}

async function shared(page: Page) {
  const state = await serveApplications(page, 'shared')
  await serveAutomation(page, undefined, false)
  await open(page, automation)
  const link = page.getByRole('link', { name: 'Manage applications' })
  await expect(link).toHaveAttribute('href', '/organization', first)
  await link.click()
  await button(page, 'New application').click()
  const form = installation(page)
  await form
    .getByRole('radio', { name: 'Install a shared application' })
    .check()
  await form
    .getByRole('textbox', { name: 'Application identifier' })
    .fill('runner')
  await button(form, 'Install').click()
  await secret(page, 'first-access')
  expect(state.created).toEqual([])
  expect(state.installs).toEqual([
    { applicationId: 'runner', scopes: ['work_items:read'] },
  ])
  await expect(button(page, 'Projects for Rule runner')).toBeVisible()
}

async function grants(page: Page) {
  const state = await serveApplications(page, 'installed')
  await open(page)
  await button(page, 'Projects for Rule runner').click(first)
  await button(page, 'Add project').click()
  await page.getByRole('combobox', { name: 'Project', exact: true }).click()
  await page.getByRole('option', { name: /Apollo/ }).click()
  const assign = page.getByRole('checkbox', {
    name: 'May assign people in automation rules',
  })
  await page.getByRole('radio', { name: 'Viewer' }).check()
  await expect(assign).toHaveCount(0)
  await page.getByRole('radio', { name: 'Editor' }).check()
  await assign.check()
  const add = button(page, 'Add')
  await add.click()
  await expect(
    page.getByText(/also be an administrator of this project/),
  ).toBeVisible()
  await expect(assign).toBeChecked()
  await add.click()
  const edit = button(page, 'Edit access to Apollo')
  await edit.click()
  await expect(assign).toBeChecked()
  await page.getByRole('radio', { name: 'Viewer' }).check()
  await button(page, 'Save').click()
  await button(page, 'More actions for Apollo').click()
  await menu(page, 'Remove access to Apollo').click()
  await button(page.getByRole('alertdialog'), 'Remove').click()
  await expect(
    page.getByText('This application has no project access.'),
  ).toBeVisible()
  await expect(edit).toHaveCount(0)
  const editor = { role: 'editor', automationAssign: true }
  expect(state.grants).toEqual([editor, editor, { role: 'viewer' }])
  expect(state.removals).toBe(1)
}

export const organizationFlows = [
  [
    'losing the organization role hides open settings and the menu entry',
    'admin',
    revoked,
  ],
  [
    'only organization administrators can open organization settings',
    'admin',
    restricted,
  ],
  [
    'a registered application resumes installation and shows each secret once',
    'admin',
    provision,
  ],
  [
    'an administrator installs a shared application from automation',
    'admin',
    shared,
  ],
  [
    'an application grant requires project authority and limits assignment to editors',
    'admin',
    grants,
  ],
  [
    'planning team edits keep every roster and review concurrent changes',
    'admin',
    planningTeams,
  ],
] as const
