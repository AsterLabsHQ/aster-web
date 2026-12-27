import { expect, type Locator, type Page } from '@playwright/test'
import { mention, messages, otherMessages, serveInbox } from './inbox'
import { recordPath, serveRecord } from './records'

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true })
const main = (page: Page) => page.getByRole('main')
const rows = (page: Page) => main(page).getByRole('listitem')
const row = (page: Page, text: string) => rows(page).filter({ hasText: text })
const entry = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Main', exact: true })
    .getByRole('link', { name: /^Inbox/ })
const days = (page: Page) => main(page).getByRole('heading', { level: 2 })
const mentioned = 'Liam Chen mentioned you'

async function open(page: Page, first?: typeof messages) {
  await page.clock.setFixedTime('2026-12-23T10:00:00Z')
  const state = await serveInbox(page, first)
  await serveRecord(page)
  await page.goto('/', { waitUntil: 'commit' })
  await expect(entry(page)).toBeVisible({ timeout: 20_000 })
  const titles = await page.evaluateHandle(() => {
    const seen: string[] = []
    new MutationObserver(() => {
      seen.push(document.title)
    }).observe(document.head, { subtree: true, childList: true })
    return seen
  })
  await entry(page).click()
  await expect(page).toHaveURL('/inbox')
  await expect(page).toHaveTitle('Inbox')
  // The frame stays while the page loads.
  expect(await titles.jsonValue()).not.toContain('Loading workspace…')
  return state
}

async function reads(page: Page) {
  const state = await open(page)
  await expect(entry(page)).toHaveAccessibleName('Inbox 3 unread')
  await expect(entry(page)).toHaveAttribute('aria-current', 'page')
  await expect(days(page)).toHaveText(['Today', 'Yesterday', 'Earlier'])
  await expect(rows(page)).toHaveCount(messages.length)
  const first = row(page, mentioned)
  await expect(first).toContainText('STORY-42 Export the plan as a spreadsheet')
  await expect(first).toContainText('Can you check the columns before Friday?')
  await expect(first).toContainText('Liam Chen · Apollo')
  await expect(row(page, 'Plan the launch')).toContainText(
    '“Plan the launch” moved from Open to In progress',
  )
  await expect(row(page, 'Plan the launch')).toContainText(
    'From: Open · To: In progress',
  )
  await expect(row(page, 'Plan the launch')).toContainText(
    'Release robot · Apollo · 3 changes · Archived',
  )
  // The page words what the kind of a message says already.
  await expect(
    row(page, 'Noor Haddad asks for access to Studio').getByRole('link'),
  ).toHaveAttribute('href', '/s/studio/members')
  await expect(row(page, 'An agent finished its work')).toContainText(
    'STORY-42 Export the plan as a spreadsheet',
  )
  await expect(
    row(page, 'Some rows could not be imported · plan.csv'),
  ).toContainText('10 rows · 7 created · 2 failed · 1 skipped')
  // Nothing is left to open.
  await expect(row(page, 'An old idea').getByRole('link')).toHaveCount(0)

  await first.getByRole('link').click()
  const drawer = page.getByRole('dialog')
  await expect(drawer).toContainText('Export the plan as a spreadsheet')
  expect(state.marked).toEqual([[{ id: messages[0]?.id, mergeCount: 1 }]])
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(first.getByRole('link')).toBeFocused()
  await expect(entry(page)).toHaveAccessibleName('Inbox 2 unread')
  await expect(button(first, 'Mark as read')).toHaveCount(0)
  // Another tab gets the page of the item.
  await expect(first.getByRole('link')).toHaveAttribute('href', recordPath)
}

async function marks(page: Page) {
  // More than the server marks at once.
  const many = Array.from({ length: 130 }, (_, index) => mention(index))
  const state = await open(page, [...messages, ...many])
  await expect(entry(page)).toContainText('99+')
  await expect(rows(page)).toHaveCount(30)
  await button(main(page), 'Load more').click()
  await expect(rows(page)).toHaveCount(60)

  await main(page).getByRole('tab', { name: 'Unread' }).click()
  const plan = row(page, 'Plan the launch')
  await button(plan, 'Mark as read').click()
  // It stays until the next reading, and so does the focus.
  await expect(plan).toHaveCount(1)
  await expect(button(plan, 'Mark as read')).toBeFocused()
  expect(state.marked.at(-1)).toEqual([{ id: messages[1]?.id, mergeCount: 3 }])

  await button(main(page), 'Mark all as read').click()
  await expect(entry(page)).toHaveAccessibleName('Inbox')
  expect(state.marked.slice(1).map((seen) => seen.length)).toEqual([100, 32])
  await expect(button(main(page), 'Mark all as read')).toBeDisabled()
  await main(page).getByRole('tab', { name: 'All' }).click()
  await main(page).getByRole('tab', { name: 'Unread' }).click()
  await expect(days(page)).toHaveText(['You’re all caught up'])
}

async function fails(page: Page) {
  const state = await open(page)
  await expect(rows(page)).toHaveCount(messages.length)
  state.down = true
  const mark = button(row(page, mentioned), 'Mark as read')
  await mark.click()
  await expect(page.locator('[data-toast]')).toContainText(
    'Couldn’t mark it as read',
  )
  // Nothing was read, and the page does not say so.
  await expect(mark).toBeEnabled()
  await expect(entry(page)).toHaveAccessibleName('Inbox 3 unread')
  await button(main(page), 'Mark all as read').click()
  await expect(button(main(page), 'Mark all as read')).toBeEnabled()
  await expect(button(main(page), 'Mark as read')).toHaveCount(3)
  await expect(entry(page)).toHaveAccessibleName('Inbox 3 unread')
  await main(page).getByRole('tab', { name: 'Unread' }).click()
  await expect(main(page)).toContainText('Couldn’t load this page')
  state.down = false
  await button(main(page), 'Try again').click()
  await expect(rows(page)).toHaveCount(3)
}

async function overlaps(page: Page) {
  const state = await open(page)
  const plan = row(page, 'Plan the launch')
  const marksIn = (text: string) => button(row(page, text), 'Mark as read')
  await expect(rows(page)).toHaveCount(messages.length)
  // Something new happens before the person marks the older version.
  state.messages = state.messages.map((one) =>
    one.id === messages[1]?.id
      ? {
          ...one,
          mergeCount: 4,
          eventType: 'work_item.resumed',
          content: {
            title: '已恢复执行',
            workItem: { title: 'Plan the launch again' },
          },
        }
      : one,
  )
  // One after the other, without waiting for the server.
  await marksIn(mentioned).click()
  await marksIn('Plan the launch').click()
  await marksIn('Noor Haddad').click()
  await expect(plan).toContainText('Plan the launch again')
  await expect(marksIn('Plan the launch')).toBeEnabled()
  await expect(entry(page)).toHaveAccessibleName('Inbox 1 unread')
  for (const text of [mentioned, 'Noor Haddad'])
    await expect(row(page, text)).not.toContainText('Unread')
  expect(state.marked).toHaveLength(3)
}

async function leaves(page: Page) {
  const state = await open(page)
  await expect(rows(page)).toHaveCount(messages.length)
  const counted = page.waitForResponse((response) =>
    response.url().endsWith('/unread-count'),
  )
  await button(row(page, mentioned), 'Mark as read').click()
  await expect(entry(page)).toHaveAccessibleName('Inbox 2 unread')
  // A request that is on its way would run out of time with the clock below.
  await counted
  expect(state.marked).toHaveLength(1)
  // As many as before, and still something new.
  state.messages = [mention(1), ...state.messages]
  await page.clock.runFor(61_000)
  await expect(entry(page)).toHaveAccessibleName('Inbox 3 unread')
  await expect(row(page, 'Message 1')).toHaveCount(1)
  // What is new in a message on the screen stays unread.
  state.messages = state.messages.map((one) =>
    one.id === messages[1]?.id ? { ...one, mergeCount: 4 } : one,
  )
  await button(main(page), 'Mark all as read').click()
  // The readings go on without the page.
  await page
    .getByRole('navigation', { name: 'Main', exact: true })
    .getByRole('link', { name: 'Spaces', exact: true })
    .click()
  await expect(page).toHaveURL('/')
  await expect(entry(page)).toHaveAccessibleName('Inbox 1 unread')
}

async function words(page: Page) {
  await open(
    page,
    otherMessages.map(([, one]) => one),
  )
  await expect(rows(page)).toHaveCount(otherMessages.length)
  for (const [title, message] of otherMessages) {
    await expect(row(page, title)).toHaveCount(1)
    const link = row(page, title).getByRole('link')
    if (message.kind === 'space_access_result')
      await expect(link).toHaveAttribute('href', '/s/studio')
    else if (message.recordId === undefined) await expect(link).toHaveCount(0)
    else await expect(link).toHaveAttribute('href', recordPath)
  }
  const overdue = row(page, 'is overdue').getByRole('link')
  await overdue.click()
  await expect(page.getByRole('dialog')).toContainText(
    'Export the plan as a spreadsheet',
  )
  await page.keyboard.press('Escape')
  await expect(overdue).toBeFocused()
}

async function grows(page: Page) {
  const state = await open(page, [])
  await expect(days(page)).toHaveText(['No messages yet'])
  await expect(entry(page)).toHaveAccessibleName('Inbox')
  state.messages = [mention(1)]
  await page.clock.runFor(61_000)
  await expect(entry(page)).toHaveAccessibleName('Inbox 1 unread')
  // The list follows the count.
  await expect(row(page, 'Message 1')).toHaveCount(1)
}

export const inboxFlows = [
  ['the inbox shows what happened and opens it', 'editor', reads],
  ['the inbox marks messages as read', 'editor', marks],
  ['the inbox keeps what is new unread', 'editor', overlaps],
  ['the inbox words every kind of message', 'editor', words],
  ['the inbox goes on without its page', 'editor', leaves],
  ['the inbox goes on after a failure', 'editor', fails],
  ['the inbox notices new messages', 'editor', grows],
] as const
