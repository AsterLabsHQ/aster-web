import { expect, type Page, type Locator } from '@playwright/test'
import {
  departmentId,
  serveApplications,
  serveTeams,
} from './organization-server'
import { member } from './session'

const first = { timeout: 20_000 }
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })

async function choose(page: Page, label: string, choice: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: choice }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

export async function planningTeams(page: Page) {
  await serveApplications(page, 'installed')
  const writes = await serveTeams(page)
  await page.goto('/organization', { waitUntil: 'commit' })
  await page.getByRole('link', { name: 'Planning teams' }).click(first)
  await expect(page).toHaveURL('/organization?section=planning-teams')
  const openTeam = button(page, 'New planning team')
  await openTeam.click()
  const dialog = page.getByRole('dialog')
  const name = dialog.getByRole('textbox', { name: 'Team name' })
  await expect(name).toBeFocused()
  await name.fill('  Studio planners  ')
  await choose(page, 'People', member.name)
  await choose(page, 'Departments', 'Product design')
  await choose(page, 'Spaces', 'Design')
  await expect(dialog).not.toContainText(departmentId)
  await button(dialog, 'Create').click()
  await expect(openTeam).toBeFocused()
  const draft = {
    name: 'Studio planners',
    visibility: 'members',
    memberIds: [member.memberId],
    departmentIds: [departmentId],
    spaceIds: ['design'],
  }
  expect(writes).toEqual([draft])
  await button(page, 'Edit Studio planners').click()
  await expect(name).toHaveValue(draft.name)
  await name.fill('Design planners')
  await button(dialog, 'Save').click()
  await expect(dialog).toContainText('Currently saved')
  await expect(dialog).toContainText('Updated elsewhere')
  await expect(name).toHaveValue('Design planners')
  await expect(dialog.getByRole('combobox', { name: 'Spaces' })).toContainText(
    'Studio',
  )
  const update = {
    ...draft,
    name: 'Design planners',
    active: true,
    revision: 1,
  }
  expect(writes).toEqual([draft, update])
  await button(dialog, 'Save changes').click()
  await expect(button(page, 'Edit Design planners')).toBeFocused()
  expect(writes.at(-1)).toEqual({
    ...update,
    spaceIds: ['design', 'studio'],
    revision: 2,
  })
  await button(page, 'Edit Design planners').click()
  await dialog.getByRole('checkbox', { name: 'Active', exact: true }).uncheck()
  await button(dialog, 'Save').click()
  const question = page.getByRole('alertdialog', {
    name: 'Deactivate Design planners?',
  })
  await button(question, 'Deactivate').click()
  await expect(
    page
      .getByRole('main')
      .getByRole('listitem')
      .filter({ hasText: 'Design planners' }),
  ).toContainText('Inactive')
  expect(writes.at(-1)).toEqual({
    ...update,
    spaceIds: ['design', 'studio'],
    active: false,
    revision: 3,
  })
  await page.goBack()
  await expect(page).toHaveURL('/organization')
  await expect(button(page, 'New application')).toBeVisible()
}
