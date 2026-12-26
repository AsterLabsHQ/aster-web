import { expect, type Locator, type Page } from '@playwright/test'
import { record, recordPath, serveRecord } from './records'
import { crowd, serveWorkload } from './workload'

const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const chart = (page: Page) =>
  page.getByRole('grid', { name: 'People schedule' })
const people = (page: Page) => chart(page).getByRole('row')
// The sums beside the name of a person.
const sums = (page: Page, text: string) => button(page.getByRole('main'), text)
const bar = (page: Page, name: RegExp) =>
  chart(page).getByRole('button', { name })
const plan = /^Export the plan as a spreadsheet, starts/
const launch = /^Plan the launch, starts/

async function open(page: Page, crowded = false) {
  await page.clock.setFixedTime('2026-12-23T10:00:00')
  const state = await serveWorkload(page, crowded)
  const { state: item } = await serveRecord(page)
  await page.goto('/s/design', { waitUntil: 'commit' })
  await page
    .getByRole('navigation', { name: 'Space navigation' })
    .getByRole('link', { name: 'People schedule' })
    .click({ timeout: 20_000 })
  await expect(page).toHaveURL('/s/design/schedule')
  await expect(page).toHaveTitle('People schedule')
  return { state, item }
}

async function shows(page: Page) {
  const { state } = await open(page)
  // The next people follow by themselves while there is room for them.
  await expect(
    sums(page, '2 scheduled 20.5h 1 day over 1 unscheduled'),
  ).toBeVisible()
  await expect(sums(page, '1 scheduled 8.01h')).toBeVisible()
  // Whoever has no work comes last.
  await expect(people(page)).toHaveCount(3)
  await expect(people(page).last()).toHaveAccessibleName('Noor Haddad')
  const load = page.locator('[data-timeline-load]')
  // The week has 20.5 hours of work. The mark stands on the one day with too much.
  await expect(load.getByText('20.5h', { exact: true })).toBeVisible()
  await expect(load.locator('[data-timeline-overload]')).toHaveCount(1)
  await button(page, 'Zoom in').click()
  await expect(load.getByText('10h', { exact: true })).toBeVisible()
  await expect(load.getByText('4h', { exact: true })).toBeVisible()
  await chart(page).focus()
  await button(page, 'Active assignee details').click()
  const details = page.getByRole('dialog')
  await expect(details).toContainText('More work than fits: Dec 22')
  await page.keyboard.press('Escape')
  await expect(details).toHaveCount(0)
  await button(page, 'Zoom out').click()
  // The later answers leave room for both bars of the first person.
  const [first, second] = [people(page).first(), people(page).nth(1)]
  await expect
    .poll(async () => {
      const above = await first.boundingBox()
      const below = await second.boundingBox()
      return above && below && Math.round(below.y - above.y - above.height)
    })
    .toBe(0)
  expect(state.questions.map(({ cursor }) => cursor)).toEqual([
    undefined,
    'second',
  ])
  for (const question of state.questions)
    expect(question).not.toHaveProperty('memberIds')
  expect(state.questions[0]).toMatchObject({
    scope: 'team',
    // The week before this one, this one and seven more.
    dateRange: { startDate: '2026-12-13', endDate: '2027-02-13' },
    includeUnscheduled: true,
    memberSort: 'allocated_minutes_desc',
  })
  // A bar opens its item, and the focus comes back to the chart.
  await bar(page, plan).click()
  const drawer = page.getByRole('dialog', { name: 'STORY-42 ' + record.title })
  await expect(drawer).toContainText('Apollo')
  await expect(button(drawer, /^Edit Status/)).toContainText('Open')
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(chart(page)).toBeFocused()
  // The item has a page of its own.
  await bar(page, plan).click()
  await button(drawer, 'Open the full page').click()
  await expect(page).toHaveURL(recordPath)
}

async function asks(page: Page) {
  const { state } = await open(page)
  await expect(bar(page, launch)).toBeVisible()
  const last = () => state.questions.at(-1)
  // One person.
  await page.getByRole('combobox', { name: 'Assignee' }).click()
  await page.getByRole('option', { name: 'Liam Chen' }).click()
  await page.keyboard.press('Escape')
  await expect.poll(() => last()?.memberIds).toEqual(['liam'])
  await expect(people(page)).toHaveCount(1)
  // The dates and the order.
  await button(page, 'Dates Around today').click()
  await button(page, 'This month').click()
  await expect
    .poll(() => last()?.dateRange)
    .toEqual({ startDate: '2026-12-01', endDate: '2026-12-31' })
  await button(page, 'Display').click()
  await page.getByRole('menuitemradio', { name: 'Fewest items first' }).click()
  await expect.poll(() => last()?.memberSort).toBe('scheduled_work_items_asc')
  await page.keyboard.press('Escape')
  await page.getByRole('searchbox', { name: 'Search work items' }).fill('Nope')
  await expect.poll(() => last()?.search).toBe('Nope')
  await expect(page.getByText('Nobody has work here')).toBeVisible()
}

async function continues(page: Page) {
  const { state } = await open(page)
  await expect(bar(page, launch)).toBeVisible()
  // What has no dates is one press away.
  await button(page, '1 to schedule').click()
  await page.getByRole('menuitem', { name: 'Plan the launch' }).click()
  const gone = page.getByRole('dialog', { name: 'Work item not available' })
  await expect(gone).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(gone).toHaveCount(0)
  // The next people do not come. The ones before stay.
  state.broken = true
  await button(page, 'Display').click()
  await page.getByRole('menuitemradio', { name: 'Most items first' }).click()
  await page.keyboard.press('Escape')
  const retry = button(page, 'Couldn’t load more. Try again')
  await expect(retry).toBeVisible()
  await expect(bar(page, plan)).toBeVisible()
  const asked = state.questions.length
  await retry.click()
  await expect.poll(() => state.questions.length).toBe(asked + 2)
  await expect(retry).toBeVisible()
  state.broken = false
  await retry.click()
  await expect(bar(page, launch)).toBeVisible()
  await expect(retry).toHaveCount(0)
  // A question without an answer.
  state.unread = true
  await page.getByRole('searchbox', { name: 'Search work items' }).fill('Plan')
  await expect(page.getByText('Couldn’t load the schedule')).toBeVisible()
  state.unread = false
  await button(page, 'Try again').click()
  await expect(bar(page, launch)).toBeVisible()
  // The page of an item is in the space of its project.
  await bar(page, launch).click()
  await expect(gone).toContainText('Studio')
  await button(gone, 'Open the full page').click()
  await expect(page).toHaveURL(/^[^?]*\/s\/studio\/p\/voyager\/r\/[^/]+$/)
}

async function works(page: Page) {
  const { state, item } = await open(page, true)
  const own = bar(page, plan)
  await expect(people(page).first()).toBeVisible()
  await chart(page).hover()
  await expect(async () => {
    await page.mouse.wheel(0, 200)
    await expect(own).toBeAttached({ timeout: 300 })
  }).toPass()
  await own.scrollIntoViewIfNeeded()
  const top = async () => Math.round((await own.boundingBox())?.y ?? 0)
  await expect(sums(page, '2 scheduled 16h').first()).toBeVisible()
  const before = await top()
  expect(await people(page).count()).toBeLessThan(crowd.length)
  // The drawer keeps the focus when its button leaves.
  item.unread = true
  await own.click()
  const drawer = page.getByRole('dialog')
  const retry = button(drawer, 'Try again')
  await expect(retry).toBeVisible({ timeout: 20_000 })
  item.unread = false
  await retry.press('Enter')
  await expect(button(drawer, /^Edit Status/)).toContainText('Open')
  await expect(drawer).toBeFocused()
  // The chart reads again after a change, and nothing in it moves.
  expect(state.questions).toHaveLength(1)
  state.minutes = '480'
  await button(drawer, /^Edit Status/).click()
  await page.getByRole('option', { name: 'In progress' }).click()
  await expect.poll(() => state.questions.length).toBe(2)
  await expect(button(drawer, /^Edit Status/)).toContainText('In progress')
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(sums(page, '2 scheduled 8h').first()).toBeVisible()
  expect(await top()).toBe(before)
}

export const peopleFlows = [
  ['the schedule shows the work of each person', 'editor', shows],
  ['the schedule asks for people, dates and an order', 'editor', asks],
  ['the schedule goes on after a failure', 'editor', continues],
  ['the schedule stays at its place after a change', 'editor', works],
] as const
