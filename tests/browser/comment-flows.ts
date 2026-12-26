import { expect, type Locator, type Page } from '@playwright/test'
import { recordPath, serveRecord } from './records'

const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const toast = (page: Page) => page.locator('[data-toast]')
const pressed = (locator: Locator, on: boolean) =>
  expect(locator).toHaveAttribute('aria-pressed', String(on))

// The comment of Liam, with the tools that show while the pointer is on it.
async function open(page: Page) {
  const server = await serveRecord(page)
  await page.goto(recordPath, { waitUntil: 'commit' })
  await page.getByRole('tab', { name: 'Comments' }).click({ timeout: 20_000 })
  const feed = page.getByRole('tabpanel', { name: 'Comments' })
  const comment = feed.getByRole('article', { name: 'Liam Chen' })
  await expect(comment).toContainText('Finance needs every column.')
  await comment.hover()
  return { ...server, feed, comment }
}
async function answer(comment: Locator, text: string) {
  const field = comment.getByRole('textbox', { name: 'Reply' })
  await expect(field).toBeFocused()
  await field.pressSequentially(text)
}
// The composer has a button of the same name as the one that opens it.
const send = (page: Page) => page.keyboard.press('Control+Enter')

async function replies(page: Page) {
  const { state, comment, holdChanges } = await open(page)
  await button(comment, 'Reply').click()
  await answer(comment, 'All of them')
  // The draft waits while the person looks at the other list.
  await page.getByRole('tab', { name: 'Activity' }).click()
  await page.getByRole('tab', { name: 'Comments' }).click()
  const field = comment.getByRole('textbox', { name: 'Reply' })
  await expect(field).toHaveText('All of them')
  await field.click()
  const release = holdChanges()
  await send(page)
  const list = comment.getByRole('list', { name: 'Replies' })
  await expect(list).toContainText('All of them')
  await expect(list.getByText('Sending…').first()).toBeVisible()
  release()
  const thread = button(comment, '1 reply')
  await expect(thread).toHaveAttribute('aria-expanded', 'true')
  await expect(list.getByRole('listitem')).toHaveCount(1)
  // A refused answer keeps its text and its place.
  state.refuse = { status: 500, code: 'internal' }
  await button(comment, 'Reply').last().click()
  await answer(comment, 'Except the notes')
  await send(page)
  await expect(list.getByRole('alert')).toBeVisible()
  await button(list, 'Try again').click()
  await expect(button(comment, '2 replies')).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list.getByRole('alert')).toHaveCount(0)
  expect(state.replies.map(({ body }) => body)).toEqual([
    'All of them',
    'Except the notes',
  ])
  expect(state.keys[1]).toBe(state.keys[2])
  // The replies load again when somebody opens the thread.
  await button(comment, '2 replies').click()
  await expect(list).toHaveCount(0)
  await expect(button(comment, '2 replies')).toBeFocused()
  await button(comment, '2 replies').click()
  await expect(list.getByRole('listitem')).toHaveCount(2)
}

async function reactions(page: Page) {
  const { state, comment, holdChanges } = await open(page)
  const release = holdChanges()
  await button(comment, 'Add a reaction').click()
  const bar = page.getByRole('toolbar', { name: 'Add a reaction' })
  await expect(button(bar, 'Thumbs up')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  // It shows before the server answers.
  const heart = button(comment, 'Heart')
  await pressed(heart, true)
  await expect(heart).toHaveText('1')
  release()
  await expect
    .poll(() => state.comments[0]?.reactions[0]?.memberIds.length)
    .toBe(1)
  // The last of several presses counts.
  await heart.click()
  await expect(heart).toHaveCount(0)
  await expect.poll(() => state.comments[0]?.reactions.length).toBe(0)
  state.refuse = { status: 403, code: 'forbidden' }
  await comment.hover()
  await button(comment, 'Add a reaction').click()
  await button(bar, 'Rocket').click()
  await expect(toast(page)).toContainText('Couldn’t save the reaction')
  await expect(button(comment, 'Rocket')).toHaveCount(0)
}

async function removes(page: Page) {
  const { state, feed, comment } = await open(page)
  await button(comment, 'Reply').click()
  await answer(comment, 'All of them')
  await send(page)
  await expect(button(comment, '1 reply')).toBeVisible()
  await comment.hover()
  await button(comment, 'Comment actions').first().click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Delete this comment?' })
  await expect(dialog).toContainText('Its replies stay.')
  await button(dialog, 'Cancel').click()
  await expect(dialog).toHaveCount(0)
  // Somebody else corrects the comment at the same time.
  const root = state.comments[0]
  if (root) root.revision += 1
  await comment.hover()
  await button(comment, 'Comment actions').first().click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await button(dialog, 'Delete').click()
  await expect(dialog.getByRole('alert')).toContainText('was changed')
  await button(dialog, 'Delete').click()
  await expect(dialog).toHaveCount(0)
  const gone = feed.getByRole('article', { name: 'Deleted comment' })
  await expect(gone).toContainText('All of them')
  await expect(gone).not.toContainText('Finance needs')
  // Nothing is left once the last reply is deleted.
  const reply = gone.getByRole('listitem')
  await reply.hover()
  await button(reply, 'Comment actions').click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await button(dialog, 'Delete').click()
  await expect(dialog).toHaveCount(0)
  await expect(gone).toHaveCount(0)
}

async function reads(page: Page) {
  const { comment } = await open(page)
  await expect(button(comment, 'Reply')).toHaveCount(0)
  await expect(button(comment, 'Add a reaction')).toHaveCount(0)
  await expect(button(comment, 'Comment actions')).toHaveCount(0)
}

export const commentFlows = [
  ['a comment takes replies', 'editor', replies],
  ['a reaction shows at once and goes back when refused', 'editor', reactions],
  ['a deleted comment stays while it has replies', 'admin', removes],
  ['a viewer only reads comments', 'viewer', reads],
] as const
