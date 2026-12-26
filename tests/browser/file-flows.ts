import { expect, type Locator, type Page } from '@playwright/test'
import { recordPath, serveRecord } from './records'

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const plan = {
  name: 'plan.csv',
  mimeType: 'text/csv',
  buffer: Buffer.alloc(2500, 'a'),
}
const cover = {
  name: 'cover.png',
  mimeType: 'image/png',
  buffer: Buffer.alloc(400, 'b'),
}

async function open(page: Page) {
  const server = await serveRecord(page)
  await page.goto(recordPath, { waitUntil: 'commit' })
  await page.getByRole('tab', { name: 'Comments' }).click({ timeout: 20_000 })
  const feed = page.getByRole('tabpanel', { name: 'Comments' })
  // The part with the new comment, below the lists.
  const footer = page
    .locator('div')
    .filter({ has: page.getByRole('textbox', { name: 'Comment' }) })
    .filter({ hasNot: page.getByRole('tabpanel') })
    .first()
  return { ...server, feed, footer }
}
async function choose(page: Page, scope: Locator, files: (typeof plan)[]) {
  const chooser = page.waitForEvent('filechooser')
  await button(scope, 'Attach files').click()
  await (await chooser).setFiles(files)
}
const fileNamed = (scope: Locator, name: string) =>
  scope
    .getByRole('list', { name: 'Files' })
    .getByRole('listitem')
    .filter({ hasText: name })

async function comments(page: Page) {
  const { state, files, feed, footer } = await open(page)
  const field = footer.getByRole('textbox')
  await field.click()
  await field.pressSequentially('See the plan')
  const release = files.holdParts()
  await choose(page, footer, [plan, cover])
  await expect(fileNamed(footer, 'plan.csv')).toBeVisible()
  await expect(footer.getByRole('progressbar').first()).toBeVisible()
  // The comment waits for its files, also for the keyboard.
  await expect(button(footer, 'Post comment')).toBeDisabled()
  await field.click()
  await page.keyboard.press('Control+Enter')
  await expect(footer).toContainText('Files are still uploading')
  release()
  await expect(
    fileNamed(footer, 'plan.csv').getByText('2.5 KB', { exact: true }),
  ).toBeVisible()
  await expect(button(footer, 'Post comment')).toBeEnabled()
  expect(files.state.parts).toBe(4)
  // One that the server refuses stays out of the way until it is removed.
  files.state.refuse = { status: 413, code: 'file_too_large' }
  await choose(page, footer, [{ ...plan, name: 'film.csv' }])
  await expect(fileNamed(footer, 'film.csv')).toContainText('Too large')
  await expect(footer).toContainText('Remove the files that weren’t uploaded')
  await button(footer, 'Remove film.csv').click()
  await expect(fileNamed(footer, 'film.csv')).toHaveCount(0)
  await button(footer, 'Post comment').click()
  const comment = feed.getByRole('article').filter({ hasText: 'See the plan' })
  await expect(fileNamed(comment, 'cover.png')).toBeVisible()
  await expect(footer.getByRole('list', { name: 'Files' })).toHaveCount(0)
  await expect
    .poll(() => state.comments[0]?.files.map(({ name }) => name))
    .toEqual(['plan.csv', 'cover.png'])
  const download = page.waitForEvent('download')
  await fileNamed(comment, 'plan.csv').getByRole('button').click()
  expect((await download).suggestedFilename()).toBe('plan.csv')
  await expect(page).toHaveURL(new RegExp(recordPath))
}

async function drops(page: Page) {
  const { files, footer } = await open(page)
  const field = footer.getByRole('textbox')
  await field.click()
  const data = await page.evaluateHandle(() => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['a,b'], 'dropped.csv', { type: 'text/csv' }))
    return transfer
  })
  await field.dispatchEvent('dragenter', { dataTransfer: data })
  await expect(footer.getByText('Drop files to attach them')).toBeVisible()
  await field.dispatchEvent('drop', { dataTransfer: data })
  await expect(footer.getByText('Drop files to attach them')).toHaveCount(0)
  await expect(
    fileNamed(footer, 'dropped.csv').getByText('3 bytes', { exact: true }),
  ).toBeVisible()
  // A lost part goes out again, and a file that nobody wants leaves the server.
  files.state.lose = 1
  await choose(page, footer, [cover])
  await expect(
    fileNamed(footer, 'cover.png').getByText('400 bytes', { exact: true }),
  ).toBeVisible()
  await button(footer, 'Remove cover.png').click()
  await expect.poll(() => files.state.cancelled).toEqual(['cover.png'])
}

export const fileFlows = [
  ['a comment waits for its files and shows them', 'editor', comments],
  ['files can be dropped, sent again and removed', 'editor', drops],
] as const
