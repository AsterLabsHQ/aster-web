import { expect, type Page } from '@playwright/test'
import { record } from './records'
import { nextId, serveSprints, sprintId } from './sprints'

const listPath = '/s/design/p/apollo/sprints'
const main = (page: Page) => page.getByRole('main')
const group = (page: Page, name: string) =>
  main(page).getByRole('region', { name: new RegExp('^' + name) })
const button = (page: Page, name: string) =>
  main(page).getByRole('button', { name, exact: true })
const move = (page: Page) => button(page, 'Move unfinished items')
const title = (page: Page) => main(page).getByRole('heading', { level: 1 })
const chart = (page: Page) =>
  main(page).getByRole('img', { name: /^Started with/ })

async function open(page: Page, path: string, role?: string) {
  await page.clock.setFixedTime('2026-12-23T10:00:00Z')
  const state = await serveSprints(page, role)
  await page.goto(path, { waitUntil: 'commit' })
  return state
}

async function lists(page: Page) {
  await open(page, '/s/design/p/apollo')
  await main(page)
    .getByRole('button', { name: 'Sprints', exact: true })
    .click({ timeout: 20_000 })
  await expect(page).toHaveURL(listPath)
  await expect(title(page)).toHaveAccessibleName('Sprints of Apollo')
  await expect(group(page, 'Active').getByRole('link')).toHaveAccessibleName(
    /Spring release.*2 days left.*3 of 7 items finished/,
  )
  await expect(group(page, 'Planned').getByRole('link')).toHaveCount(1)
  await expect(group(page, 'Completed')).toHaveCount(0)
  await button(page, 'Load more').click()
  await expect(group(page, 'Completed').getByRole('link')).toContainText(
    'Winter release',
  )
  await expect(button(page, 'New sprint')).toBeVisible()

  await group(page, 'Active').getByRole('link').click()
  await expect(page).toHaveURL(listPath + '/' + sprintId)
  await expect(title(page)).toHaveAccessibleName('Spring release')
  await expect(chart(page)).toBeVisible()
  await chart(page).scrollIntoViewIfNeeded()
  const place = await chart(page).boundingBox()
  if (!place) throw Error('Missing chart')
  // The fourth of thirteen days, then one with an unknown status.
  const day = async (index: number) => {
    await page.mouse.move(
      place.x + ((index + 0.5) * place.width) / 13,
      place.y + place.height / 2,
    )
  }
  await day(4)
  await expect(page.getByRole('tooltip')).toHaveText(
    'Dec 17: 7 of 8 unfinished',
  )
  await day(6)
  await expect(page.getByRole('tooltip')).toHaveText('Dec 19: 8 in the sprint')
  await button(page, 'Show as table').click()
  await expect(chart(page)).toHaveCount(0)
  const row = main(page).getByRole('row', { name: /^Dec 19/ })
  await expect(row.getByRole('cell')).toHaveText(['Unknown', '8'])
  await expect(main(page).getByRole('row')).toHaveCount(12)
  await button(page, 'Show as chart').click()
  await expect(chart(page)).toBeVisible()
  await button(page, 'All sprints').click()
  await expect(page).toHaveURL(listPath)
  await expect(title(page)).toHaveAccessibleName('Sprints of Apollo')
}

async function moves(page: Page) {
  const state = await open(page, listPath + '/' + sprintId)
  await expect(group(page, 'Unfinished').getByRole('link')).toHaveCount(4, {
    timeout: 20_000,
  })
  await expect(
    group(page, 'Unfinished').getByRole('link', { name: /Send invitations/ }),
  ).toContainText('Added later')
  await move(page).click()
  const dialog = page.getByRole('dialog', { name: 'Move unfinished items' })
  await expect(dialog).toContainText('4 items are unfinished')
  const target = dialog.getByRole('combobox', { name: 'Move to' })
  await expect(target).toHaveText('Summer release (Planned)')
  const submit = dialog.getByRole('button', { name: 'Move', exact: true })

  // Somebody was faster.
  state.refuse = { status: 409, code: 'stale_revision' }
  await submit.click()
  await expect(dialog.getByRole('alert')).toContainText(
    'The sprint changed in the meantime',
  )
  state.skipped = 1
  await submit.click()
  await expect(dialog).toHaveCount(0)
  const notice = page.getByRole('region', { name: 'Notifications' })
  await expect(notice).toContainText('3 items moved')
  await expect(notice).toContainText('1 item stayed, because it can’t be moved')
  await expect(group(page, 'Unfinished').getByRole('link')).toHaveCount(1)
  expect(state.moves).toEqual(
    [1, 2].map(() => ({ revision: record.revision, targetSprintId: nextId })),
  )

  // The last one leaves every sprint.
  state.skipped = 0
  await move(page).click()
  await expect(dialog).toContainText('1 item is unfinished')
  await target.click()
  await page.getByRole('option', { name: 'No sprint' }).click()
  await submit.click()
  await expect(dialog).toHaveCount(0)
  await expect(group(page, 'Unfinished')).toHaveCount(0)
  await expect(move(page)).toHaveCount(0)
  expect(state.moves.at(-1)).toEqual({ revision: record.revision })
}

async function items(page: Page) {
  await open(page, listPath + '/' + sprintId)
  const row = group(page, 'Unfinished').getByRole('link', {
    name: new RegExp(record.title),
  })
  await row.click({ timeout: 20_000 })
  const drawer = page.getByRole('dialog')
  await expect(drawer.getByRole('heading', { level: 2 }).first()).toHaveText(
    record.title,
  )
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(row).toBeFocused()

  await button(page, 'Open work item').click()
  await expect(title(page)).toHaveAccessibleName('SPRINT-7')
  await main(page).getByRole('tab', { name: 'Sprint', exact: true }).click()
  await expect(chart(page)).toBeVisible()
  await expect(group(page, 'Finished').getByRole('link')).toHaveCount(3)
  await expect(group(page, 'Ended early').getByRole('link')).toHaveCount(1)
  await expect(group(page, 'Removed').getByRole('link')).toHaveCount(1)
}

async function reads(page: Page) {
  const state = await open(page, listPath, 'viewer')
  const active = group(page, 'Active').getByRole('link')
  await expect(active).toBeVisible({ timeout: 20_000 })
  await expect(button(page, 'New sprint')).toHaveCount(0)
  await active.click()
  await expect(chart(page)).toBeVisible()
  await expect(move(page)).toHaveCount(0)

  state.empty = true
  await button(page, 'All sprints').click()
  await expect(main(page).getByText('No sprints yet')).toBeVisible()
}

export const sprintFlows = [
  ['sprints lead from their list to how each one goes', 'editor', lists],
  ['a sprint hands on what is not finished', 'editor', moves],
  ['the items of a sprint open beside it', 'editor', items],
  ['a viewer only reads the sprints', 'viewer', reads],
] as const
