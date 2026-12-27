import { expect, type Page } from '@playwright/test'
import { serveMyWork, workItems } from './my-work'
import { record, recordPath } from './records'

const main = (page: Page) => page.getByRole('main')
const rows = (page: Page) => main(page).getByRole('link')
const sheet = (page: Page) => rows(page).filter({ hasText: record.title })
const finished = (page: Page) =>
  main(page).getByRole('switch', { name: 'Show finished' })
const button = (page: Page, name: string) =>
  main(page).getByRole('button', { name, exact: true })

async function open(page: Page) {
  // Wednesday in the English reader's week, ending on Saturday.
  await page.clock.setFixedTime('2026-12-23T10:00:00Z')
  const state = await serveMyWork(page)
  await page.goto('/', { waitUntil: 'commit' })
  const rail = page.getByRole('navigation', { name: 'Main', exact: true })
  const entry = rail.getByRole('link', { name: 'My work', exact: true })
  await entry.click({ timeout: 20_000 })
  const links = rail.getByRole('link')
  await expect(links.nth(1)).toHaveAccessibleName(/^Inbox/)
  await expect(links.nth(2)).toHaveAccessibleName('My work')
  await expect(links.nth(3)).toHaveAccessibleName('Cross-project views')
  await expect(links.nth(4)).toHaveAccessibleName('Spaces')
  await expect(page).toHaveURL('/my-work')
  await expect(page).toHaveTitle('My work')
  await expect(entry).toHaveAttribute('aria-current', 'page')
  await expect(
    main(page).getByRole('heading', { level: 1 }),
  ).toHaveAccessibleName('My work')
  return state
}

async function groups(page: Page, names: string[]) {
  const headings = main(page).getByRole('heading', { level: 2 })
  await expect(headings).toHaveCount(names.length)
  for (const [index, name] of names.entries())
    await expect(headings.nth(index)).toHaveAccessibleName(name)
}

async function dates(page: Page) {
  const state = await open(page)
  const first = ['Overdue 1 item', 'Today 1 item', 'This week 2 items']
  await groups(page, first)
  await expect(
    main(page).getByRole('tab', { name: 'By due date', selected: true }),
  ).toBeVisible()
  await expect(finished(page)).not.toBeChecked()
  expect(state.asked).toEqual([
    { limit: '50', sort: 'dueDate', includeCompleted: 'false' },
  ])
  // Both dates count already, though just the first item has arrived.
  const week = main(page).getByRole('region', { name: 'This week 2 items' })
  await expect(week.getByRole('link')).toHaveText([/Draft the invitation/])
  const report = sheet(page)
  await expect(report).toHaveAccessibleName(/Overdue · Dec 22/)
  await expect(report).toContainText('STORY-42')
  await expect(report.getByText('Story', { exact: true })).toBeVisible()
  await expect(report).toContainText('In progress')
  await expect(report).toContainText('Apollo')
  await expect(report).not.toContainText('Node')
  const review = rows(page).filter({ hasText: 'Check the captions' })
  await expect(review).toHaveAccessibleName(/Due today · Dec 23/)
  await expect(review).toContainText(
    'Nodes: Design review, Fact check and 1 more',
  )
  await expect(review).not.toContainText(/open/i)
  await review.hover()
  await expect(page.getByRole('tooltip')).toHaveText(
    /Design review.*Dec 24.*Fact check.*Dec 23.*Copy review.*Dec 26/s,
  )
  await button(page, 'Load more').click()
  await groups(page, [...first, 'Later 1 item', 'No due date 1 item'])
  await expect(week.getByRole('link')).toHaveText([
    /Draft the invitation/,
    /Send invitations/,
  ])
  await expect(rows(page)).toHaveCount(workItems.length)
  await expect(main(page).getByText('That’s everything')).toBeVisible()
  expect(state.asked.at(-1)?.cursor).toBe('date+false+next')

  await page.setViewportSize({ width: 390, height: 700 })
  const project = main(page).getByRole('tab', { name: 'By project' })
  await expect(project).toBeInViewport({ ratio: 1 })
  await expect(finished(page)).toBeInViewport({ ratio: 1 })
  const firstLine = await finished(page).boundingBox()
  const secondLine = await project.boundingBox()
  if (!firstLine || !secondLine) throw Error('Missing list controls')
  expect(secondLine.y).toBeGreaterThan(firstLine.y + firstLine.height)
  await review.scrollIntoViewIfNeeded()
  await expect(review).toBeInViewport({ ratio: 1 })
  expect(
    await main(page).evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true)
  await project.click()
  await groups(page, ['Trailer', 'Apollo'])
}

async function projects(page: Page) {
  const state = await open(page)
  await button(page, 'Load more').click()
  await expect(rows(page)).toHaveCount(workItems.length)
  await main(page).getByRole('tab', { name: 'By project' }).click()
  await groups(page, ['Trailer', 'Apollo'])
  const apollo = main(page).getByRole('region', { name: 'Apollo', exact: true })
  await expect(apollo.getByRole('link')).toHaveCount(1)
  await expect(apollo.getByRole('link')).toContainText(record.title)
  await expect(sheet(page)).not.toContainText('Apollo')
  expect(state.asked.at(-1)).toEqual({
    limit: '50',
    sort: 'project',
    includeCompleted: 'false',
  })
  state.down = true
  await button(page, 'Load more').click()
  const retry = button(page, 'Couldn’t load more. Try again')
  await expect(retry).toBeVisible()
  await expect(rows(page)).toHaveCount(3)
  state.down = false
  await retry.click()
  await groups(page, ['Trailer', 'Apollo', 'Voyager'])
  await expect(apollo.getByRole('link')).toHaveCount(3)
  await expect(apollo.getByRole('link')).toContainText([
    record.title,
    'Send invitations',
    'Collect the assets',
  ])
  expect(state.asked.slice(-2).map(({ cursor }) => cursor)).toEqual([
    'project+false+next',
    'project+false+next',
  ])
  await main(page).getByRole('tab', { name: 'By due date' }).click()
  await expect(rows(page)).toHaveCount(3)
  await expect(button(page, 'Load more')).toBeVisible()
}

async function changes(page: Page) {
  await page.setViewportSize({ width: 1200, height: 720 })
  const state = await open(page)
  const row = sheet(page)
  await expect(row).toHaveAttribute('href', recordPath)
  await row.click()
  const drawer = page.getByRole('dialog', { name: 'STORY-42 ' + record.title })
  await expect(drawer).toBeFocused()
  await expect(drawer).toBeInViewport()
  await expect(page).toHaveURL('/my-work')
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(row).toBeFocused()
  await expect(row).toBeInViewport({ ratio: 1 })

  const kept = await row.elementHandle()
  const before = await kept.boundingBox()
  expect(before).toBeTruthy()
  await row.press('Enter')
  await drawer.getByRole('button', { name: /^Edit Status/ }).click()
  await page.getByRole('option', { name: 'Closed' }).click()
  const form = page.getByRole('dialog', { name: 'Close the story' })
  await form.getByRole('textbox', { name: 'Reason' }).fill('Delivered')
  let release!: () => void
  state.hold = new Promise((resolve) => {
    release = resolve
  })
  try {
    await form.getByRole('button', { name: 'Move' }).click()
    await expect(form).toHaveCount(0)
    await expect.poll(() => state.asked.length).toBe(2)
    // The old list stays put while its next reading is still on the way.
    expect(await kept.evaluate((node) => node.isConnected)).toBe(true)
    expect(await kept.boundingBox()).toEqual(before)
    await expect(row).toContainText('In progress')
  } finally {
    release()
  }
  await groups(page, ['Today 1 item', 'This week 2 items'])
  await expect(row).toHaveCount(0)
  await expect(drawer).toContainText('Closed')
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await button(page, 'Load more').click()
  await expect(rows(page)).toHaveCount(workItems.length - 1)
  await finished(page).click()
  await expect(finished(page)).toBeChecked()
  await expect(row).toHaveAccessibleName(/Finished/)
  await expect(row).toContainText('Closed')
  await expect(rows(page)).toHaveCount(3)
  expect(state.asked.at(-1)).toEqual({
    limit: '50',
    sort: 'dueDate',
    includeCompleted: 'true',
  })
  await finished(page).click()
  await expect(row).toHaveCount(0)
  await expect(rows(page)).toHaveCount(3)
}

async function fails(page: Page) {
  const state = await open(page)
  await expect(rows(page)).toHaveCount(3)
  state.down = true
  await main(page).getByRole('tab', { name: 'By project' }).click()
  await groups(page, ['Couldn’t load this page'])
  state.down = false
  state.empty = true
  await button(page, 'Try again').click()
  await groups(page, ['Nothing is waiting for you'])
  await expect(rows(page)).toHaveCount(0)
  await expect(button(page, 'Load more')).toHaveCount(0)
  expect(state.asked.at(-1)).toEqual(state.asked.at(-2))
}

async function states(page: Page) {
  const state = await open(page)
  const filters = main(page).getByRole('group', { name: 'Why it waits' })
  const chip = (name: string) => filters.getByRole('button', { name })
  for (const [index, name] of [
    'Waiting for me 1',
    'Assigned to me 5',
    'Waiting for others 1',
  ].entries())
    await expect(filters.getByRole('button').nth(index)).toHaveAccessibleName(
      name,
    )
  await expect(filters.getByRole('button')).toHaveCount(3)
  const review = rows(page).filter({ hasText: 'Check the captions' })
  await expect(
    review.getByText('Waiting for me', { exact: true }),
  ).toBeVisible()
  let release!: () => void
  state.hold = new Promise((resolve) => {
    release = resolve
  })
  try {
    await chip('Waiting for me 1').click()
    // The filters stay where they are while the list is read.
    await expect(chip('Waiting for me 1')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(rows(page)).toHaveCount(0)
  } finally {
    release()
  }
  await expect(rows(page)).toHaveText([/Check the captions/])
  // Every row waits for the same now.
  await expect(review.getByText('Waiting for me', { exact: true })).toHaveCount(
    0,
  )
  expect(state.asked.at(-1)).toEqual({
    limit: '50',
    sort: 'dueDate',
    includeCompleted: 'false',
    handlingStates: 'waiting_for_me',
  })
  await chip('Assigned to me 5').click()
  await expect(rows(page)).toHaveCount(3)
  await expect(button(page, 'Load more')).toBeVisible()
  await chip('Assigned to me 5').click()
  await expect(rows(page)).toHaveCount(1)
  state.empty = true
  await finished(page).click()
  await groups(page, ['Nothing in this state'])
  state.empty = false
  await chip('Waiting for me 0').click()
  await expect(rows(page)).toHaveCount(3)
}

export const myWorkFlows = [
  ['my work counts whole groups by due date', 'editor', dates],
  ['my work continues projects across pages', 'editor', projects],
  ['my work shows what waits for the member', 'editor', states],
  ['my work refreshes after a change in the drawer', 'editor', changes],
  ['my work retries a failed read and shows an empty list', 'editor', fails],
] as const
