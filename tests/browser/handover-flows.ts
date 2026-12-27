import { expect, type Locator, type Page } from '@playwright/test'
import { failed, frozen, serveDeactivation, serveHandover } from './handover'
import { serveMyWork } from './my-work'
import { serveList } from './record-list'
import { recordPath } from './records'
import { member } from './session'

const firstPage = { timeout: 20_000 }
const polling = { timeout: 15_000 }
const request = {
  memberId: 'liam',
  successorId: member.memberId,
  kinds: ['assignee', 'roles', 'nodeOwners'],
}
const modal = (page: Page) =>
  page.getByRole('dialog', { name: 'Hand over work' })
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const menu = (page: Page, name = 'Liam Chen') =>
  button(page, 'Actions for ' + name)
const option = (page: Page, name: string) =>
  page.getByRole('option', { name, exact: true })
const picker = (page: Page) =>
  modal(page).getByRole('combobox', { name: 'Successor' })

async function visit(page: Page) {
  await page.goto('/s/design/p/apollo/members', { waitUntil: 'commit' })
  await expect(page.getByRole('main')).toContainText('Liam Chen', firstPage)
}
async function select(page: Page, action: string, who?: string) {
  await menu(page, who).press('Enter')
  await page.getByRole('menuitem', { name: action, exact: true }).press('Enter')
}
async function preview(page: Page, who = member.name) {
  await picker(page).click()
  await option(page, who).click()
  await button(modal(page), 'Preview').click()
  await expect(modal(page)).toContainText('1 item can be handed over')
}

async function conflict(page: Page) {
  const state = await serveHandover(page)
  state.preview = {
    ...state.preview,
    assigneeItems: 3,
    nodeOwnerItems: 1,
    soleActiveNodeItems: 1,
    eligibleItems: 2,
    blockedItems: 1,
    hiddenItems: 4,
    rejections: [frozen],
  }
  state.stale = true
  await visit(page)
  await menu(page, 'Triage Bot').click()
  await expect(page.getByRole('menuitem')).toHaveText(['Remove'])
  await page.keyboard.press('Escape')
  await select(page, 'Hand over work')
  const dialog = modal(page)
  await expect(dialog).toContainText('Liam Chen')
  await expect(picker(page)).toBeFocused()
  await picker(page).click()
  // An active viewer may be an assignee. Liam, the bot and disabled Noor cannot take over.
  await expect(page.getByRole('option')).toHaveCount(2)
  await expect(option(page, 'Rosa Lind')).toBeVisible()
  await option(page, member.name).click()
  await dialog.getByRole('checkbox', { name: 'Item roles' }).uncheck()
  await dialog.getByRole('combobox', { name: 'Work item types' }).click()
  await option(page, 'Story').click()
  await page.keyboard.press('Escape')
  const chosen = {
    ...request,
    kinds: ['assignee', 'nodeOwners'],
    typeIds: ['story'],
  }
  await button(dialog, 'Preview').click()
  await expect(dialog).toContainText('2 items can be handed over')
  await expect(dialog).toContainText('4 hidden items')
  const counts = dialog.getByRole('list', { name: 'Open items by assignment' })
  await expect(counts.getByRole('listitem')).toHaveText([
    /Item assignees\s*3 items/,
    /Unfinished node owners\s*1 item/,
    /Active node with no other eligible owner\s*1 item/,
  ])
  await expect(dialog).toContainText(
    'Membership and permissions stay the same.',
  )
  const link = dialog.getByRole('link')
  await expect(link).toHaveAccessibleName('Open item 1')
  await expect(link).toHaveAttribute('href', recordPath)
  await expect(dialog).toContainText('This item is frozen.')
  await expect(dialog).not.toContainText(/SERVER_ONLY|01981f3e/)
  expect(state.previews).toEqual([chosen])
  const first = { ...chosen, previewHash: state.preview.previewHash }
  state.preview = {
    ...state.preview,
    eligibleItems: 3,
    assigneeItems: 4,
    previewHash: 'b'.repeat(64),
  }
  await button(dialog, 'Start').click()
  await expect(dialog).toContainText(
    'Work changed. Review the new preview before starting.',
  )
  await expect(dialog).toContainText('3 items can be handed over')
  expect(state.previews).toEqual([chosen, chosen])
  expect(state.starts).toEqual([first])

  state.rejected = 2
  const second = { ...chosen, previewHash: state.preview.previewHash }
  await button(dialog, 'Start').click()
  await expect(dialog).toContainText('1 item handed over', polling)
  await expect(link).toHaveAttribute(
    'href',
    '/s/design/p/apollo/r/' + failed.id,
  )
  await expect(dialog).toContainText('2 items failed')
  await expect(dialog).toContainText('1 hidden item')
  await expect(dialog).toContainText('This item is frozen.')
  await expect(dialog).not.toContainText(/SERVER_ONLY|01981f3e/)
  expect(state.starts).toEqual([first, second])
  // A retry asks about today's remaining work and waits for another decision.
  state.preview = {
    ...state.preview,
    eligibleItems: 1,
    assigneeItems: 2,
    previewHash: 'c'.repeat(64),
  }
  await button(dialog, 'Preview remaining work').click()
  await expect(dialog).toContainText('1 item can be handed over')
  expect(state.previews).toEqual([chosen, chosen, chosen])
  expect(state.starts).toEqual([first, second])
  await button(dialog, 'Back').click()
  await expect(picker(page)).toContainText(member.name)
  await expect(
    dialog.getByRole('checkbox', { name: 'Item roles' }),
  ).not.toBeChecked()
  await expect(
    dialog.getByRole('combobox', { name: 'Work item types' }),
  ).toContainText('Story')
  state.rejected = 0
  await button(dialog, 'Preview').click()
  await button(dialog, 'Start').click()
  await expect(dialog).toContainText('1 item handed over', polling)
  await expect(dialog).not.toContainText('2 items failed')
  expect(state.starts.at(-1)).toEqual({
    ...chosen,
    previewHash: state.preview.previewHash,
  })
}

async function removal(page: Page) {
  const state = await serveHandover(page)
  await visit(page)
  const question = page.getByRole('alertdialog')
  await select(page, 'Remove')
  await button(question, 'Remove').click()
  await expect(question).toHaveAccessibleName('Hand over Liam Chen’s work?')
  await expect(question).toContainText('only eligible owner of an active node')
  await expect(question).not.toContainText('SERVER_ONLY')
  await button(question, 'Hand over work').click()
  await preview(page)
  await button(modal(page), 'Start').click()
  await expect(modal(page)).toContainText('1 item handed over', polling)
  await button(modal(page), 'Close').click()
  await expect(menu(page)).toBeFocused()
  expect(state.starts).toEqual([
    { ...request, previewHash: state.preview.previewHash },
  ])
  expect(state.removals).toBe(1)
  await select(page, 'Remove')
  await expect(question).toHaveAccessibleName('Remove Liam Chen?')
  await button(question, 'Remove').click()
  await expect(page.getByRole('main')).not.toContainText('Liam Chen')
  expect(state.removals).toBe(2)
}

async function runBeside(page: Page) {
  const state = await serveHandover(page)
  state.running = true
  await visit(page)
  await select(page, 'Hand over work', member.name)
  await preview(page, 'Liam Chen')
  await button(modal(page), 'Start').click()
  await expect(modal(page)).toContainText('0 of 1 item processed', polling)
  await button(modal(page), 'Close').click()
  await expect(menu(page, member.name)).toBeFocused()
  expect(state.previews).toEqual([
    { ...request, memberId: member.memberId, successorId: 'liam' },
  ])
  return state
}
async function background(page: Page) {
  const work = await serveMyWork(page)
  const state = await runBeside(page)
  await page.getByRole('link', { name: 'My work', exact: true }).click()
  const main = page.getByRole('main')
  await expect(main).toContainText('Check the captions')
  work.empty = true
  state.running = false
  const notice = page.getByRole('region', { name: 'Notifications' })
  await expect(notice).toContainText('Handover finished', polling)
  await expect(main).toContainText('Nothing is waiting for you')
  await button(notice, 'View results').click()
  await expect(modal(page)).toContainText('1 item handed over')
  expect(state.starts).toHaveLength(1)
}
async function list(page: Page) {
  const { state: items } = await serveList(page, 'admin')
  const state = await runBeside(page)
  await page
    .getByRole('navigation', { name: 'Space navigation' })
    .getByRole('link', { name: 'Apollo' })
    .click()
  await page.getByRole('main').getByRole('link', { name: 'Story' }).click()
  const row = page.getByRole('rowheader', {
    name: 'Story number 1',
    exact: true,
  })
  await expect(row).toBeVisible()
  const before = items.questions.length
  state.running = false
  await expect(
    page.getByRole('region', { name: 'Notifications' }),
  ).toContainText('Handover finished', polling)
  await expect.poll(() => items.questions.length).toBeGreaterThan(before)
  await expect(row).toBeVisible()
}
async function organization(page: Page) {
  const state = await serveDeactivation(page)
  await page.goto('/members', { waitUntil: 'commit' })
  await expect(menu(page)).toBeVisible(firstPage)
  await select(page, 'Deactivate')
  await button(page.getByRole('alertdialog'), 'Deactivate').click()
  await expect(page.getByRole('main')).toContainText(
    'Liam Chen was deactivated',
  )
  await expect(button(page, 'Hand over work')).toBeVisible()
  await expect(menu(page)).toBeEnabled()
  await select(page, 'Hand over work')
  const dialog = modal(page)
  await dialog.getByRole('combobox', { name: 'Project' }).click()
  await page.getByRole('option', { name: /Apollo/ }).click()
  await button(dialog, 'Continue').click()
  await preview(page)
  expect(state.previews).toEqual([request])
  expect(state.starts).toHaveLength(0)
}
async function readOnly(page: Page) {
  const state = await serveHandover(page, false)
  await visit(page)
  await expect(page.getByRole('main')).toContainText('Access disabled')
  await expect(page.getByRole('button', { name: /^Actions for / })).toHaveCount(
    0,
  )
  expect(state.previews).toHaveLength(0)
}

async function revoked(page: Page) {
  const state = await serveHandover(page)
  state.preview = { ...state.preview, blockedItems: 1, rejections: [frozen] }
  await visit(page)
  await select(page, 'Hand over work')
  await preview(page)
  const dialog = modal(page)
  await expect(dialog.getByRole('link')).toHaveAttribute('href', recordPath)
  state.forbidden = true
  await button(dialog, 'Start').click()
  await expect(dialog).toContainText('Only project administrators')
  await expect(dialog.getByRole('link')).toHaveCount(0)
  await expect(dialog).not.toContainText(/frozen|SERVER_ONLY/)
  expect(state.starts).toHaveLength(1)
}

export const handoverFlows = [
  [
    'a handover keeps its choices through a conflict and previews remaining work',
    'admin',
    conflict,
  ],
  [
    'a blocked removal offers handover and waits for an explicit removal',
    'admin',
    removal,
  ],
  ['a handover refreshes My work after the dialog closes', 'admin', background],
  ['a handover refreshes the open project list', 'admin', list],
  [
    'a deactivated member can hand over work in a chosen project',
    'admin',
    organization,
  ],
  ['a project editor cannot start a handover', 'editor', readOnly],
  ['a refused start hides the previous handover preview', 'admin', revoked],
] as const
