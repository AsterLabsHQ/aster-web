import { expect, type Locator, type Page } from '@playwright/test'
import { serveCreating } from './creates'
import { contracts, recordPath, serveRecord } from './records'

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
async function choose(
  page: Page,
  scope: Page | Locator,
  files: (typeof plan)[],
  label = 'Attach files',
) {
  const chooser = page.waitForEvent('filechooser')
  await button(scope, label).click()
  await (await chooser).setFiles(files)
}
const fileNamed = (scope: Page | Locator, name: string, list = 'Files') =>
  scope
    .getByRole('list', { name: list })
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
  await expect(fileNamed(footer, 'plan.csv')).toContainText(' of ')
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

async function fields(page: Page) {
  const { state, files } = await serveRecord(page)
  const old = files.keep('signed.csv', 1200)
  state.moreFields.push(contracts)
  Object.assign(state.record.values, { contracts: [old] })
  const values = () => new Map(Object.entries(state.record.values))
  const named = (name: string) => fileNamed(page, name, 'Contracts')
  await page.goto(recordPath, { waitUntil: 'commit' })
  await expect(named('signed.csv')).toBeVisible({ timeout: 20_000 })
  const add = 'Add files to Contracts'
  await choose(page, page, [cover], add)
  await expect(named('cover.png')).toBeVisible()
  await expect(named('cover.png')).not.toContainText(' of ')
  await expect
    .poll(() => files.filesOf(values().get('contracts') as string[]))
    .toMatchObject([{ name: 'signed.csv' }, { name: 'cover.png' }])
  // A refused file stays on the list, and trying again needs no new upload.
  state.refuse = { status: 409, code: 'stale_revision' }
  const { parts } = files.state
  await choose(page, page, [plan], add)
  await expect(named('plan.csv')).toContainText('Somebody else changed')
  const sent = files.state.parts
  expect(sent).toBe(parts + 3)
  await button(named('plan.csv'), 'Upload plan.csv again').click()
  await expect(named('plan.csv').getByText('2.5 KB')).toBeVisible()
  expect(files.state.parts).toBe(sent)
  await expect(page.getByRole('list', { name: 'Contracts' })).toHaveCount(1)
  await expect(named('')).toHaveCount(3)
  // Somebody else adds one meanwhile, and removing another does not lose it.
  const theirs = files.keep('theirs.csv', 900)
  const now = values().get('contracts') as string[]
  Object.assign(state.record.values, { contracts: [...now, theirs] })
  await button(named('signed.csv'), 'Remove signed.csv').click()
  await expect(named('signed.csv')).toHaveCount(0)
}

async function creates(page: Page) {
  const { files } = await serveRecord(page)
  const state = await serveCreating(page)
  const { story } = state.forms
  state.forms.story = {
    ...story,
    fields: story.fields.map((one) =>
      one.id === 'files' ? { ...one, required: true } : one,
    ),
  }
  await page.goto('/s/design/p/apollo', { waitUntil: 'commit' })
  await button(page, 'New item').click({ timeout: 20_000 })
  const form = page.getByRole('dialog', { name: /^New / })
  await form.getByRole('textbox', { name: 'Title', exact: true }).fill('Launch')
  await button(form, 'Create').click()
  await expect(form).toContainText('Files cannot be empty')
  await expect(button(form, 'Attach files')).toBeFocused()
  const release = files.holdParts()
  await choose(page, form, [plan, cover])
  await button(form, 'Create').click()
  await expect(form).toContainText('Files are still uploading')
  expect(state.seen).toEqual([])
  release()
  await expect(form).not.toContainText('Files are still uploading')
  await button(form, 'Remove cover.png').click()
  await button(form, 'Create').click()
  await expect(form).toHaveCount(0)
  expect(
    files.filesOf(state.seen[0]?.body.values?.files as string[]),
  ).toMatchObject([{ name: 'plan.csv' }])
  // The next item starts without them.
  await button(page, 'New item').click()
  await expect(button(form, 'Attach files')).toBeVisible()
  await expect(form.getByRole('list', { name: 'Files' })).toHaveCount(0)
}

async function looks(page: Page) {
  const { state, files } = await serveRecord(page)
  state.moreFields.push(contracts)
  const names = ['scene.png', 'plan.csv', 'brief.pdf']
  Object.assign(state.record.values, {
    contracts: names.map((name) => files.keep(name, 1200)),
  })
  const list = page.getByRole('list', { name: 'Contracts' })
  const scene = list.getByRole('button', { name: /^scene\.png/ })
  await page.goto(recordPath, { waitUntil: 'commit' })
  await scene.click({ timeout: 20_000 })
  const viewer = page.getByRole('dialog', { name: 'scene.png' })
  await expect(viewer.getByRole('img', { name: 'scene.png' })).toBeVisible()
  await expect(viewer).toContainText('1 of 2')
  await expect(button(viewer, 'Previous file')).toBeDisabled()
  // The keys pass over the table, which can only be saved.
  await page.keyboard.press('ArrowRight')
  const brief = page.getByRole('dialog', { name: 'brief.pdf' })
  await expect(
    page.frameLocator('iframe[title="brief.pdf"]').getByText('First page'),
  ).toBeVisible()
  await expect(button(brief, 'Next file')).toBeDisabled()
  const saved = page.waitForEvent('download')
  await button(brief, 'Download').click()
  await saved
  // An answer that says no can be asked for again.
  const address = '**/attachments/*'
  await page.route(address, (route) =>
    route.fulfill({
      status: 404,
      json: { code: 'attachment_not_found', message: '' },
    }),
  )
  await button(brief, 'Previous file').click()
  await expect(viewer.getByRole('alert')).toContainText('no longer there')
  await page.unroute(address)
  await button(viewer, 'Try again').click()
  await expect(viewer.getByRole('img', { name: 'scene.png' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(viewer).toHaveCount(0)
  await expect(scene).toBeFocused()
  const table = page.waitForEvent('download')
  await list.getByRole('button', { name: /^plan\.csv/ }).click()
  await table
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

export const fileFlows = [
  ['a picture of an item opens in the page', 'editor', looks],
  ['a field of an item keeps files', 'editor', fields],
  ['a new item waits for its files', 'editor', creates],
  ['a comment waits for its files and shows them', 'editor', comments],
  ['files can be dropped, sent again and removed', 'editor', drops],
] as const
