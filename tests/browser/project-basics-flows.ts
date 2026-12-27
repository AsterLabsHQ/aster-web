import { expect, type Page } from '@playwright/test'
import { serveDefinition } from './project-definitions'
import { projects } from './session'

const firstPage = { timeout: 20_000 }
const path = '/open/v1/projects/apollo/settings'
const settings = '/s/design/p/apollo/settings'

async function rename(page: Page) {
  await serveDefinition(page)
  let name = 'Apollo'
  const sent: unknown[] = []
  await page.route(path, async (route) => {
    const request = route.request()
    if (request.method() === 'PUT') {
      const body = request.postDataJSON() as {
        name: string
        expectedName: string
      }
      sent.push(body)
      if (body.expectedName !== name)
        return route.fulfill({
          status: 409,
          json: { code: 'stale_project_settings', message: '' },
        })
      name = body.name
    }
    return route.fulfill({
      json: { projectId: 'apollo', name, accessRequestsEnabled: true },
    })
  })
  await page.route('/open/v1/projects', (route) =>
    route.fulfill({
      json: {
        items: projects.map((one) =>
          one.id === 'apollo' ? { ...one, name } : one,
        ),
      },
    }),
  )
  await page.goto(settings + '?section=basics', { waitUntil: 'commit' })
  const main = page.getByRole('main')
  const field = main.getByRole('textbox', { name: 'Project name' })
  await expect(field).toHaveValue('Apollo', firstPage)
  const save = main.getByRole('button', { name: 'Rename', exact: true })
  await field.fill(' ')
  await save.click()
  await expect(field).toBeFocused()
  await expect(main).toContainText('Enter a name')
  expect(sent).toEqual([])
  await field.fill('Artemis')
  name = 'Apollo 11'
  await save.click()
  await expect(main.getByRole('alert')).toContainText(
    'Somebody else renamed the project to Apollo 11.',
  )
  await expect(field).toHaveValue('Artemis')
  await save.click()
  await expect(page.locator('[data-toast]')).toContainText('Renamed to Artemis')
  expect(sent).toEqual([
    { name: 'Artemis', expectedName: 'Apollo' },
    { name: 'Artemis', expectedName: 'Apollo 11' },
  ])
  await expect(
    page
      .getByRole('navigation', { name: 'Space navigation' })
      .getByRole('link', { name: 'Artemis' }),
  ).toBeVisible()
  await expect(save).toBeDisabled()
}

async function sprints(page: Page) {
  const state = await serveDefinition(page)
  await page.goto(settings + '?section=types', { waitUntil: 'commit' })
  const edit = (name: string) =>
    page.getByRole('button', { name: 'Edit “' + name + '”', exact: true })
  await edit('Story').click(firstPage)
  const dialog = page.getByRole('dialog')
  const sprint = dialog.getByRole('switch', { name: 'These items are sprints' })
  await expect(sprint).toHaveAttribute('aria-disabled', 'true')
  await expect(dialog).toContainText('First add a relation')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  // With such a relation the setting is one press away.
  state.draft.relations.push({
    id: 'plan',
    name: 'Planned work',
    reverseName: 'Sprint',
    sourceTypeId: 'story',
    targetTypeId: 'task',
    targetMax: 1,
  })
  await page.reload({ waitUntil: 'commit' })
  await edit('Story').click(firstPage)
  await sprint.click()
  const relations = dialog.getByRole('combobox', { name: 'Plan items through' })
  await expect(dialog).toContainText('Planned work · Task')
  await expect(relations).toBeVisible()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.draft.types.find(({ id }) => id === 'story')).toMatchObject({
    sprint: { itemRelationIds: ['plan'] },
  })

  // The relation stays as long as the sprints need it.
  await page
    .getByRole('navigation', { name: 'Sections of the settings' })
    .getByRole('link', { name: 'Relations', exact: true })
    .click()
  await page
    .getByRole('button', { name: 'More for “Planned work”', exact: true })
    .click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  const question = page.getByRole('alertdialog')
  await expect(question).toContainText(
    'Story plans its items through this relation.',
  )
  await expect(
    question.getByRole('button', { name: 'Remove', exact: true }),
  ).toBeDisabled()
  await question.getByRole('button', { name: 'Cancel' }).click()
  await expect(question).toHaveCount(0)
  await edit('Planned work').click()
  await dialog
    .getByRole('combobox', { name: 'How many of “Story” one “Task” can have' })
    .click()
  await page.getByRole('option', { name: 'Any number', exact: true }).click()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toContainText('needs at most one of them')
  expect(state.draft.relations[0]).toMatchObject({ targetMax: 1 })
}

export const projectBasicsFlows = [
  ['a project is renamed after somebody else was faster', 'admin', rename],
  [
    'a type becomes a sprint type and keeps the relation that fills it',
    'admin',
    sprints,
  ],
] as const
