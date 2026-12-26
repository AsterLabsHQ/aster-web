import { expect, type Locator, type Page } from '@playwright/test'
import { recordPath, serveRecord } from './records'

const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const toast = (page: Page) => page.locator('[data-toast]')
const pressed = (locator: Locator, on: boolean) =>
  expect(locator).toHaveAttribute('aria-pressed', String(on))

// The comment of Liam, with the tools that show while the pointer is on it.
async function open(page: Page, moderates = false) {
  const server = await serveRecord(page)
  server.state.moderates = moderates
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
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await expect(list.getByText('Sending…')).toHaveCount(0)
  // Everything shows, so there is nothing to open.
  await expect(button(comment, '1 reply')).toHaveCount(0)
  // A refused answer keeps its text and its place.
  state.refuse = { status: 500, code: 'internal' }
  await button(comment, 'Reply').last().click()
  await answer(comment, 'Except the notes')
  await send(page)
  await expect(list.getByRole('alert')).toBeVisible()
  await button(list, 'Try again').click()
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list.getByRole('alert')).toHaveCount(0)
  expect(state.replies.map(({ body }) => body)).toEqual([
    'All of them',
    'Except the notes',
  ])
  expect(state.keys[1]).toBe(state.keys[2])
}

async function threads(page: Page) {
  const { state } = await serveRecord(page)
  const root = state.comments[0]
  if (!root) throw Error('Missing comment')
  const { replyCount: _, ...plain } = root
  root.replyCount = 5
  state.replies = ['One', 'Two', 'Three', 'Four', 'Five'].map(
    (body, index) => ({
      ...plain,
      id: `7a2d3b45-1c6e-4d9f-8b82-3e4f5a6b7d0${String(index)}`,
      body,
      authorMemberId: index === 4 ? 'maya' : 'liam',
      parentCommentId: root.id,
    }),
  )
  await page.goto(recordPath, { waitUntil: 'commit' })
  await page.getByRole('tab', { name: 'Comments' }).click({ timeout: 20_000 })
  const comment = page
    .getByRole('tabpanel', { name: 'Comments' })
    .getByRole('article', { name: 'Liam Chen' })
    .first()
  const list = comment.getByRole('list', { name: 'Replies' })
  const replies = list.getByRole('listitem')
  // The newest ones come with the comment.
  await expect(replies).toHaveText([/Three/, /Four/, /Five/])
  const toggle = button(comment, '5 replies')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(replies).toHaveCount(5)
  await expect(toggle).toBeFocused()
  // The server says who may do what.
  const own = replies.filter({ hasText: 'Five' })
  await replies.filter({ hasText: 'Four' }).hover()
  await expect(
    button(replies.filter({ hasText: 'Four' }), 'Comment actions'),
  ).toHaveCount(0)
  await own.hover()
  await button(own, 'Comment actions').click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  const field = own.getByRole('textbox')
  await expect(field).toBeFocused()
  await field.press('End')
  await field.pressSequentially(' and a half')
  await page.keyboard.press('Control+Enter')
  await expect(own).toContainText('Edited')
  await toggle.click()
  await expect(replies).toHaveText([/Three/, /Four/, /Five and a half/])
  // An older one moves up when one of them goes.
  await own.hover()
  await button(own, 'Comment actions').click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Delete this comment?' })
  await button(dialog, 'Delete').click()
  await expect(dialog).toHaveCount(0)
  await expect(button(comment, '4 replies')).toBeVisible()
  await expect(replies).toHaveText([/Two/, /Three/, /Four/])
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
  const heart = button(comment, 'Heart 1')
  await pressed(heart, true)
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
  await expect(button(comment, 'Rocket 1')).toHaveCount(0)
}

async function removes(page: Page) {
  const { state, feed, comment } = await open(page, true)
  await button(comment, 'Reply').click()
  await answer(comment, 'All of them')
  await send(page)
  await expect(comment.getByRole('listitem')).toHaveCount(1)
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
  ['a long thread shows its newest replies first', 'editor', threads],
  ['a reaction shows at once and goes back when refused', 'editor', reactions],
  ['a deleted comment stays while it has replies', 'admin', removes],
  ['a viewer only reads comments', 'viewer', reads],
] as const
