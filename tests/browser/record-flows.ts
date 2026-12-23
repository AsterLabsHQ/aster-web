import { expect, type Page } from '@playwright/test'
import { recordId, recordPath, serveRecord } from './records'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const title = (page: Page) => page.getByRole('heading', { level: 2 })
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const toast = (page: Page) => page.locator('[data-toast]')
const tab = (page: Page, name: string) => page.getByRole('tab', { name })

async function open(page: Page) {
  const server = await serveRecord(page)
  await page.goto(recordPath)
  await expect(title(page)).toHaveText('Export the plan as a spreadsheet', {
    // The first page of a new browser. WebKit can need longer on a busy machine.
    timeout: 20_000,
  })
  return server
}

async function rename(page: Page, text: string) {
  await button(page, 'Edit title').click()
  const field = page.getByRole('textbox', { name: 'Title' })
  await field.fill(text)
  await field.press('Enter')
}

async function saves(page: Page) {
  const { state } = await open(page)
  await expect(page).toHaveTitle('STORY-42 Export the plan as a spreadsheet')
  await expect(heading(page)).toHaveAccessibleName('STORY-42')
  // The server computes it.
  await expect(page.locator('dd', { hasText: '12.50' })).toBeVisible()
  await expect(button(page, /^Edit Score/)).toHaveCount(0)
  // Two saves in a row, each with the revision that the one before left.
  await rename(page, 'Export the roadmap')
  await expect(title(page)).toHaveText('Export the roadmap')
  await button(page, /^Edit Effort/).click()
  const effort = page.getByRole('textbox', { name: 'Effort' })
  await effort.fill('12.5')
  await effort.press('Enter')
  await button(page, /^Edit Status/).click()
  await expect(page.getByRole('option')).toHaveText(['Open', 'In progress'])
  await page.getByRole('option', { name: 'In progress' }).click()
  await expect
    .poll(() => state.record)
    .toMatchObject({ title: 'Export the roadmap', status: 'doing' })
  expect(
    state.seen.map(({ revision, ...change }) => {
      expect(revision).toMatch(/^[0-9a-f]{64}$/)
      return change
    }),
  ).toEqual([
    { title: 'Export the roadmap' },
    { values: { effort: 12.5 } },
    { status: 'doing' },
  ])
  // The next step of the workflow.
  await button(page, /^Edit Status/).click()
  await expect(page.getByRole('option')).toHaveText(['In progress', 'Closed'])
  await page.keyboard.press('Escape')
  await expect(toast(page)).toHaveCount(0)
}

async function conflict(page: Page) {
  const { state, changeBehind } = await open(page)
  changeBehind('Export everything')
  await rename(page, 'Export the roadmap')
  await expect(toast(page)).toContainText('Somebody else changed this item')
  await expect(title(page)).toHaveText('Export everything')
  expect(state.record.title).toBe('Export everything')
  await rename(page, 'Export the roadmap')
  await expect(title(page)).toHaveText('Export the roadmap')
  await expect.poll(() => state.record.title).toBe('Export the roadmap')
  state.refuse = { status: 403, code: 'record_action_forbidden' }
  await rename(page, 'Export nothing')
  await expect(
    toast(page).filter({ hasText: 'You don’t have permission' }),
  ).toBeVisible()
  await expect(title(page)).toHaveText('Export the roadmap')
}

async function comments(page: Page) {
  const { state } = await open(page)
  await tab(page, 'Comments').click()
  const feed = page.getByRole('tabpanel')
  await expect(feed).toContainText('Finance needs every column.')
  const field = page.getByRole('textbox', { name: 'Comment' })
  await field.click()
  await field.pressSequentially('Done on Friday')
  state.refuse = { status: 500, code: 'internal' }
  await button(page, 'Post comment').click()
  await expect(toast(page)).toContainText('Couldn’t save the comment')
  await expect(field).toHaveText('')
  await expect(feed).toContainText('Not sent')
  await expect(feed).toContainText('Done on Friday')
  // The answer to the comment is enough to show it.
  state.unread = true
  await button(page, 'Try again').click()
  await expect(feed).not.toContainText('Not sent')
  await expect(feed.getByText('Done on Friday')).toHaveCount(1)
  // The second attempt cannot add the comment twice.
  expect(state.keys).toHaveLength(2)
  expect(state.keys[0]).toBeTruthy()
  expect(state.keys[1]).toBe(state.keys[0])
  state.unread = false
  // Only the own comment can be corrected.
  await expect(button(page, 'Comment actions')).toHaveCount(1)
}

async function activity(page: Page) {
  const { state } = await open(page)
  await tab(page, 'Activity').click()
  const lines = page.getByRole('tabpanel').getByRole('listitem')
  await expect(lines).toHaveCount(4)
  await expect(lines.nth(0)).toContainText('changed Due2027-03-05')
  await expect(lines.nth(1)).toContainText('Finance needs every column.')
  await expect(lines.nth(2)).toContainText('made 4 changes')
  await expect(lines.nth(3)).toContainText('changed Status')
  await button(page, 'Show earlier activity').click()
  await expect(lines).toHaveCount(5)
  await expect(lines.nth(0)).toContainText('created the item')
  await expect(button(page, 'Show earlier activity')).toHaveCount(0)
  // A comment appears here as well.
  const field = page.getByRole('textbox', { name: 'Comment' })
  await field.click()
  await field.pressSequentially('Done')
  await button(page, 'Post comment').click()
  await expect(lines).toHaveCount(6)
  await expect(lines.nth(5)).toContainText('Done')
  await expect.poll(() => state.keys.length).toBe(1)
}

async function reads(page: Page) {
  await open(page)
  await expect(
    page.getByText('Web', { exact: true }).filter({ visible: true }),
  ).toBeVisible()
  await expect(button(page, /^Edit /)).toHaveCount(0)
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await page.route('/open/v1/projects/apollo/records/' + recordId, (route) =>
    route.fulfill({ status: 404, json: { code: 'gone', message: '' } }),
  )
  await page.reload()
  await expect(heading(page)).toHaveAccessibleName('Work item not available')
  await button(page, 'Go to the project').click()
  await expect(heading(page)).toHaveAccessibleName('Apollo')
}

export const recordFlows = [
  ['a work item saves its fields one after the other', 'editor', saves],
  ['a work item keeps the change of somebody else', 'editor', conflict],
  ['a comment is sent once', 'editor', comments],
  ['the activity shows changes and comments in order', 'editor', activity],
  ['a viewer reads a work item', 'viewer', reads],
] as const
