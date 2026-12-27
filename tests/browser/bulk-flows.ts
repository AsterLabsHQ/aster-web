import { expect, type Locator, type Page } from '@playwright/test'
import { serveLifecycleBatch, serveProgress } from './bulk'
import { editFields } from './bulk-edit'
import { workflowChanges } from './bulk-workflow'

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const grid = (page: Page) => page.getByRole('grid', { name: 'Work items' })
const check = (page: Page, title: string) =>
  grid(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: title, exact: true }) })
    .getByRole('checkbox', { name: /^Select/ })
const bar = (page: Page) => page.getByRole('toolbar', { name: 'Bulk actions' })
const notice = (page: Page) =>
  page.getByRole('region', { name: 'Notifications' })
const dialog = (page: Page, name: string) =>
  page.getByRole('dialog', { name, exact: true })
const item = ({ id, revision }: { id: string; revision: string }) => ({
  id,
  revision,
})
const soon = { timeout: 15_000 }
const project = '/s/design/p/apollo'
const archive = 'Archive items'
const remove = 'Move items to the recycle bin'

async function open(page: Page) {
  await page.goto(project + '/m/story', { waitUntil: 'commit' })
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '53', {
    timeout: 20_000,
  })
}

async function command(page: Page, name: string) {
  const more = button(bar(page), 'More')
  await expect(more).toBeInViewport()
  await more.press('Enter')
  await page.getByRole('menuitem', { name, exact: true }).press('Enter')
  return dialog(page, name)
}

async function frozen(page: Page) {
  const { state, first, second, next, progress, addStory, complete } =
    await serveProgress(page)
  const items = state.rows.filter(({ id }) => id !== second.id).map(item)
  await page.setViewportSize({ width: 440, height: 840 })
  await open(page)
  await grid(page).getByRole('checkbox', { name: 'Select all rows' }).click()
  await expect(button(bar(page), 'More')).toBeEnabled()
  expect(state.selections).toEqual([
    {
      query: {
        typeIds: ['story'],
        fieldSorts: [{ property: 'manual', direction: 'asc' }],
      },
    },
  ])
  addStory()
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '54', soon)
  await expect(check(page, next.title)).not.toBeChecked()
  await expect(check(page, first.title)).toBeChecked()
  await check(page, second.title).click()
  const review = await command(page, archive)
  await expect(review).toContainText(first.title)
  expect(progress.created).toEqual([])
  await button(review, 'Start bulk change').click()
  await expect(notice(page)).toContainText('25 of 51 items processed', soon)
  expect(progress.reads).toBeGreaterThan(0)
  expect(progress.created).toEqual([
    { action: 'archive', expectedConfigRevision: 1, items },
  ])
  expect(state.selections).toHaveLength(1)

  await page.setViewportSize({ width: 1440, height: 900 })
  await page
    .getByRole('navigation', { name: 'Space navigation' })
    .getByRole('link', { name: 'Apollo' })
    .click()
  await expect(page).toHaveURL(project)
  complete()
  await expect(notice(page)).toContainText('50 items changed. Refused 1.', soon)
  await button(notice(page), 'View results').click()
  const results = dialog(page, 'Bulk change complete')
  await expect(results.getByRole('link', { name: 'Item 1' })).toHaveAttribute(
    'href',
    project + '/r/' + first.id,
  )
  await expect(results).toContainText('A related item blocks this action.')
  await expect(results).not.toContainText('SERVER_ONLY')
  await expect(results).not.toContainText(first.id)
  await expect(button(results, 'Select refused items')).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByRole('main').getByRole('link', { name: 'Story' }).click()
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '4')
  await button(page, 'List actions').click()
  await page.getByRole('menuitem', { name: 'Bulk changes' }).click()
  await button(dialog(page, 'Bulk changes'), 'View results').click()
  await expect(results.getByRole('link', { name: first.title })).toBeVisible()
  await button(results, 'Select refused items').click()
  await expect(check(page, first.title)).toBeChecked()
  await expect(check(page, second.title)).not.toBeChecked()
  await expect(check(page, next.title)).not.toBeChecked()
}

async function cancel(page: Page) {
  const { progress } = await serveProgress(page)
  await open(page)
  await expect.poll(() => progress.lists).toBeGreaterThan(0)
  const lists = progress.lists
  progress.exists = true
  await page.reload({ waitUntil: 'commit' })
  await expect(notice(page)).toContainText('25 of 51 items processed', soon)
  expect(progress.lists).toBeGreaterThan(lists)
  expect(progress.created).toEqual([])
  await button(notice(page), 'View progress').click()
  await button(
    dialog(page, 'Bulk change in progress'),
    'Cancel bulk change',
  ).click()
  const question = page.getByRole('alertdialog', {
    name: 'Cancel this bulk change?',
  })
  await expect(question).toContainText('Changes already made will stay.')
  expect(progress.cancels).toBe(0)
  await button(question, 'Cancel bulk change').click()
  const result = dialog(page, 'Bulk change canceled')
  await expect(result).toContainText('25 items changed')
  await expect(result).toContainText('26 items left unprocessed.')
  expect(progress.cancels).toBe(1)
}

async function refused(page: Page) {
  const { first, second, actions } = await serveLifecycleBatch(page)
  actions.blocked = true
  await page.setViewportSize({ width: 440, height: 840 })
  await open(page)
  await check(page, first.title).click()
  await check(page, second.title).click()
  const review = await command(page, archive)
  const apply = button(review, 'Apply changes')
  await expect(review).toContainText('This item has active children.')
  await expect(review).toContainText('2 items will stay unchanged')
  await expect(review.getByRole('link', { name: first.title })).toHaveAttribute(
    'href',
    project + '/r/' + first.id,
  )
  await expect(review).not.toContainText('SERVER_ONLY')
  await expect(apply).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(check(page, first.title)).toBeChecked()
  await expect(check(page, second.title)).toBeChecked()
  expect(actions.applies).toEqual([])

  actions.blocked = false
  actions.conflicts.push(
    'stale_revision',
    'invalid_record_batch_lifecycle_preview',
  )
  await command(page, archive)
  await expect(review.getByRole('link')).toHaveText([
    '1. ' + second.title,
    '2. ' + first.title,
  ])
  for (const count of [1, 2]) {
    await apply.click()
    await expect(review).toContainText(
      'These items changed. Review the current values',
    )
    await button(review, 'Refresh selection').click()
    await expect(apply).toBeEnabled()
    await expect(review).toContainText('Revised by another member')
    expect(actions.previews.at(-1)?.items).toEqual([first, second].map(item))
    expect(actions.applies).toHaveLength(count)
    expect(actions.saved).toEqual([])
  }
  await apply.click()
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '51')
  const revisions = [second, first].map(item)
  await button(notice(page), 'Undo').click()
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '53')
  await expect(check(page, first.title)).not.toBeChecked()
  expect(actions.saved.map(({ action }) => action)).toEqual([
    'archive',
    'restore',
  ])
  expect(actions.saved[1]?.items).toEqual(revisions)
  expect(actions.keys.size).toBe(4)
}

async function bins(page: Page) {
  const { state, first, second, actions, deleted } =
    await serveLifecycleBatch(page)
  await open(page)
  await check(page, first.title).click()
  await check(page, second.title).click()
  actions.canRecover = false
  const preview = await command(page, remove)
  await button(preview, 'Apply changes').click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toHaveAccessibleName('Move 2 items to the recycle bin?')
  expect(actions.applies).toEqual([])
  await button(confirm, remove).click()
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '51')
  await expect(notice(page)).toContainText('2 items changed')
  await expect(button(notice(page), 'Undo')).toHaveCount(0)
  expect(deleted).toEqual(new Set([first.id, second.id]))
  expect(actions.previews.at(-1)?.action).toBe('recover')
  actions.canRecover = true
  const recovering = [first, second].map(item)

  const archived = state.rows.slice(2, 4).map(item)
  for (const { id } of archived) state.archived.add(id)
  await page.goto(project + '/archive', { waitUntil: 'commit' })
  await page.getByRole('checkbox', { name: 'Select loaded items' }).click(soon)
  await button(page, 'Restore').click()
  await button(dialog(page, 'Restore'), 'Apply changes').click()
  await expect.poll(() => actions.saved[1]?.items).toEqual(archived)
  await expect(page.getByRole('main')).not.toContainText('Story number 17')
  await page.getByRole('tab', { name: 'Recycle bin' }).click()
  const pick = (name: string) =>
    page.getByRole('checkbox', { name: 'Select ' + name, exact: true })
  await pick(first.title).click()
  await pick(second.title).click()
  await button(page, 'Recover').click()
  await button(dialog(page, 'Recover'), 'Apply changes').click()
  await expect.poll(() => actions.saved[2]?.items).toEqual(recovering)
  await expect(pick(first.title)).toHaveCount(0)
  await expect(pick(second.title)).toHaveCount(0)
  expect(deleted.size).toBe(0)
  expect(actions.saved.map(({ action }) => action)).toEqual([
    'delete',
    'restore',
    'recover',
  ])
}

export const bulkFlows = [
  [
    'a field change needs explicit clearing and a fresh review after a conflict',
    'editor',
    editFields,
  ],
  [
    'status and node actions explain which workflows can change',
    'editor',
    workflowChanges,
  ],
  [
    'a frozen selection excludes late matches and can reselect refused items',
    'admin',
    frozen,
  ],
  ['a running bulk change can be canceled after reloading', 'admin', cancel],
  [
    'archive keeps refused selections and confirms new previews before undo',
    'admin',
    refused,
  ],
  [
    'deletion confirms the count and both project bins support bulk recovery',
    'admin',
    bins,
  ],
] as const
