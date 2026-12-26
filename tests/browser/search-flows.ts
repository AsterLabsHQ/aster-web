import { expect, type Page } from '@playwright/test'
import { record, recordId, recordPath, serveRecord } from './records'
import { serveSearch } from './search'

const firstPage = { timeout: 20_000 }
const opener = (page: Page) =>
  page.getByRole('button', { name: 'Search', exact: true })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Search' })
const field = (page: Page) =>
  dialog(page).getByRole('combobox', {
    name: 'Search codes, titles, descriptions and comments',
  })
const hits = (page: Page) => dialog(page).getByRole('option')
const chosen = (page: Page) => dialog(page).locator('[data-highlighted]')

async function open(page: Page) {
  const state = await serveSearch(page)
  await serveRecord(page)
  await page.goto('/', { waitUntil: 'commit' })
  await expect(opener(page)).toBeVisible(firstPage)
  return state
}

async function finds(page: Page) {
  const state = await open(page)
  await page.keyboard.press('Control+k')
  await expect(field(page)).toBeFocused(firstPage)
  await expect(dialog(page)).toContainText('What you open appears here.')
  await page.keyboard.type('PLAN')
  await expect(hits(page)).toHaveText([
    /^Export the plan as a spreadsheetSTORY-42 · Apollo$/,
    /^Plan the launchVoyager$/,
    /^Weekly numbersThe board reads the Plan every FridayVoyager$/,
  ])
  expect(state.asked).toEqual([
    {
      query: 'PLAN',
      categories: ['work_items', 'projects'],
      includeCompleted: true,
      limit: 10,
    },
  ])
  // The title keeps its own letters.
  await expect(
    hits(page).nth(1).getByText('Plan', { exact: true }),
  ).toBeVisible()
  await expect(chosen(page)).toContainText(record.title)
  await page.keyboard.press('ArrowDown')
  await expect(chosen(page)).toContainText('Plan the launch')
  await page.keyboard.press('ArrowUp')
  await expect(chosen(page)).toContainText(record.title)
  await field(page).fill('story-42')
  await expect(hits(page)).toHaveText([record.title + 'STORY-42 · Apollo'])
  await expect(chosen(page)).toHaveAttribute('href', recordPath)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(recordPath)
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('main')).toContainText(record.title, firstPage)
  await expect(page.getByRole('main')).toBeFocused()
  // The next time it stands there without a search.
  await expect.poll(() => state.visited).toEqual([recordId])
  await page.keyboard.press('Control+k')
  await expect(field(page)).toHaveValue('')
  await expect(
    dialog(page).getByRole('group', { name: 'Recently opened' }),
  ).toContainText(record.title + 'STORY-42 · Apollo')
}

async function returns(page: Page) {
  await open(page)
  await opener(page).click()
  await expect(field(page)).toBeFocused(firstPage)
  await page.keyboard.type('voy')
  const project = hits(page).filter({ hasText: 'Voyager' })
  await expect(project).toHaveCount(1)
  // It is a link, for another tab too.
  await expect(project).toHaveAttribute('href', '/s/design/p/voyager')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(opener(page)).toBeFocused()
  // The keys open it once, also while it is open.
  await page.keyboard.press('Control+k')
  await page.keyboard.press('Control+k')
  await expect(dialog(page)).toHaveCount(1)
  await expect(field(page)).toHaveValue('')
  await expect(field(page)).toBeFocused()
  await page.keyboard.type('voy')
  await project.click()
  await expect(page).toHaveURL('/s/design/p/voyager')
  await expect(dialog(page)).toHaveCount(0)
  // The page that is open already keeps the focus too.
  const main = page.getByRole('main')
  await expect(main).toBeFocused()
  await page.keyboard.press('Control+k')
  await expect(field(page)).toBeFocused()
  await page.keyboard.type('voy')
  await expect(project).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toHaveCount(0)
  await expect(main).toBeFocused()
  // Not above another dialog.
  await main.getByRole('button', { name: 'New item', exact: true }).click()
  const form = page.getByRole('dialog')
  await expect(form).toBeVisible(firstPage)
  await page.keyboard.press('Control+k')
  await expect(form).toHaveCount(1)
  await expect(dialog(page)).toHaveCount(0)
}

async function waits(page: Page) {
  const state = await open(page)
  await opener(page).click()
  await expect(field(page)).toBeFocused(firstPage)
  await page.keyboard.type('launch')
  await expect(hits(page)).toHaveCount(1)
  // Enter never opens a hit of an earlier search.
  let release: ((nothing: undefined) => void) | undefined
  state.hold = new Promise((resolve) => {
    release = resolve
  })
  await field(page).fill('weekly')
  await page.keyboard.press('Enter')
  await expect.poll(() => state.asked.length).toBe(2)
  await page.keyboard.press('Enter')
  await expect(hits(page)).toContainText(['Plan the launch'])
  await expect(page).toHaveURL('/')
  release?.(undefined)
  await expect(hits(page)).toContainText(['Weekly numbers'])
  state.hold = undefined

  state.more = true
  await field(page).fill('plan')
  await expect(dialog(page)).toContainText('There are more results.')
  state.more = false
  await field(page).fill('nothing like this')
  await expect(dialog(page)).toContainText('No results. Try other words.')
  await field(page).fill('zz')
  await expect(dialog(page)).toContainText('One or two characters only find')
  state.down = true
  await field(page).fill('numbers')
  await expect(dialog(page)).toContainText('Couldn’t search')
  state.down = false
  await expect(hits(page)).toHaveCount(0)
  await dialog(page).getByRole('button', { name: 'Try again' }).click()
  await expect(hits(page)).toContainText(['Weekly numbers'])
  await expect(field(page)).toBeFocused()
  await expect(chosen(page)).toContainText('Weekly numbers')
  // A text that is too long finds what its beginning finds.
  await field(page).fill('x'.repeat(300))
  await expect(dialog(page)).toContainText('No results. Try other words.')
}

async function covers(page: Page) {
  await open(page)
  // Every keyboard has the key at the same place.
  await page.evaluate(() => {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'л',
        code: 'KeyK',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  await expect(field(page)).toBeFocused(firstPage)
  // The hits are no stops of their own.
  await page.keyboard.type('voy')
  await expect(hits(page)).toHaveCount(1)
  await page.keyboard.press('Tab')
  await expect(hits(page).first()).not.toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  // Above a menu, which is there again afterwards.
  const account = page.getByRole('button', { name: 'Maya Patel' })
  await account.click()
  await expect(page.getByRole('menu')).toBeFocused()
  await page.keyboard.press('Control+k')
  await expect(field(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('menu')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(account).toBeFocused()
}

async function breaks(page: Page) {
  await page.route(/\/assets\/search-/, (route) => route.abort())
  await open(page)
  for (let time = 0; time < 2; time++) {
    await opener(page).click()
    const toast = page.locator('[data-toast]')
    await expect(toast).toContainText('Couldn’t search')
    await toast
      .getByRole('button', {
        name: 'Dismiss notification',
        includeHidden: true,
      })
      .click()
    await expect(toast).toHaveCount(0)
  }
  // The page stays.
  await expect(page.getByRole('heading', { name: 'Spaces' })).toBeVisible()
}

export const searchFlows = [
  ['the search finds an item and opens it', 'editor', finds],
  ['the search opens from the rail and goes back', 'editor', returns],
  ['the search waits for its answer', 'editor', waits],
  ['the search opens above a menu', 'editor', covers],
  ['the search leaves the page when it cannot load', 'editor', breaks],
] as const
