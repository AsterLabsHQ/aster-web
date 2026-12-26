import { expect, type Page } from '@playwright/test'
import { serveMyTime } from './my-time'
import { serveMyWork } from './my-work'
import { record, recordPath } from './records'

const main = (page: Page) => page.getByRole('main')
const button = (page: Page, name: string) =>
  main(page).getByRole('button', { name, exact: true })
const numbers = (page: Page) =>
  main(page).getByRole('region', { name: 'Work time in numbers' })

async function open(page: Page) {
  // Wednesday in a week that begins on Sunday, December 20.
  await page.clock.setFixedTime('2026-12-23T10:00:00Z')
  await serveMyWork(page)
  const state = await serveMyTime(page)
  await page.goto('/my-work', { waitUntil: 'commit' })
  await button(page, 'My work time').click({ timeout: 20_000 })
  await expect(page).toHaveURL('/my-work/time')
  await expect(page).toHaveTitle('My work time')
  await expect(
    main(page).getByRole('heading', { level: 1 }),
  ).toHaveAccessibleName('My work time')
  return state
}

async function reads(page: Page) {
  const state = await open(page)
  await expect(numbers(page)).toContainText('Logged13h 30m')
  await expect(numbers(page)).toContainText('Available36hStandard 40h')
  await expect(numbers(page)).toContainText('Utilization38%')
  // Monday and Tuesday have entries, and Wednesday is not over.
  await expect(numbers(page)).toContainText('Days without entries0')
  expect(state.asked).toEqual([
    { startDate: '2026-12-20', endDate: '2026-12-26', limit: '50' },
  ])
  const chart = main(page).getByRole('img', { name: 'Work time by day' })
  await expect(chart).toBeVisible()
  await expect(chart.locator('[data-trend-line="over"]')).toHaveAttribute(
    'd',
    /^M/,
  )
  await button(page, 'Show as table').click()
  const table = main(page).getByRole('table', { name: 'Work time by day' })
  await expect(table.getByRole('row')).toHaveCount(8)
  await expect(table.getByRole('row').nth(3)).toHaveText('Dec 229h 30m8h')
  await expect(table.getByRole('row').nth(5)).toHaveText('Dec 240h4h')

  const tuesday = main(page).getByRole('region', { name: 'Dec 22 9h 30m' })
  await expect(tuesday.getByRole('link')).toHaveCount(2)
  await expect(tuesday.getByRole('link').first()).toContainText(
    'Checked the columns',
  )
  await expect(tuesday.getByRole('link').last()).toContainText('On a node')
  await button(page, 'Load more').click()
  // Nobody knows an address for an item whose project is gone.
  const monday = main(page).getByRole('region', { name: 'Dec 21 4h' })
  await expect(monday).toContainText(record.title)
  await expect(monday.getByRole('link')).toHaveCount(0)
  await expect(main(page).getByText('That’s everything')).toBeVisible()
}

async function moves(page: Page) {
  const state = await open(page)
  await button(page, 'Later dates').click()
  await expect(
    main(page).getByRole('heading', { name: 'No work time in this period' }),
  ).toBeVisible()
  expect(state.asked.at(-1)).toMatchObject({
    startDate: '2026-12-27',
    endDate: '2027-01-02',
  })
  state.down = true
  await button(page, 'Later dates').click()
  await expect(
    main(page).getByRole('heading', { name: 'Couldn’t load work time' }),
  ).toBeVisible()
  state.down = false
  await button(page, 'Try again').click()
  await expect(numbers(page)).toContainText('Logged0h')
  await button(page, 'This week').click()
  await expect(numbers(page)).toContainText('Logged13h 30m')

  const link = main(page).getByRole('link', { name: /Checked the columns/ })
  await expect(link).toHaveAttribute('href', recordPath)
  await link.click()
  const drawer = page.getByRole('dialog', { name: 'STORY-42 ' + record.title })
  await expect(drawer).toBeVisible()
  // What was logged beside the page shows once the item is closed.
  state.entries = state.entries.slice(1)
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(numbers(page)).toContainText('Logged5h 30m')
  await expect(link).toHaveCount(0)
  await button(page, 'My work').click()
  await expect(page).toHaveURL('/my-work')
}

export const myTimeFlows = [
  ['my work time stands against the available time', 'editor', reads],
  ['my work time moves through the weeks', 'editor', moves],
] as const
