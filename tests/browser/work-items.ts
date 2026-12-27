import { expect, type Locator, type Page } from '@playwright/test'
import { transfer } from './grid-clipboard'
import { expectActive } from './grid-editing'
import { settled } from './settled'

export const workItemPictures = [
  'table',
  'gantt',
  'drawing',
  'board',
  'calendar',
  'drawer',
  'bugs',
  'narrow',
] as const
type Story = 'table' | 'grouped' | 'gantt' | 'board' | 'calendar'

const columns = {
  number: 1,
  title: 2,
  status: 3,
  schedule: 6,
  estimate: 7,
  labels: 8,
}
const second = 'Refresh the project dashboard'

const table = (page: Page) =>
  page.getByRole('grid', { name: 'Work items', exact: true })
const row = (page: Page, index: number) =>
  table(page).locator('tr[data-index="' + String(index) + '"]')
const cell = (page: Page, index: number, column: keyof typeof columns) =>
  row(page, index).locator('[aria-colindex="' + String(columns[column]) + '"]')
const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' })
const tab = (page: Page, name: string) =>
  page
    .getByRole('tablist', { name: 'View tabs' })
    .getByRole('tab', { name, exact: true })
const search = (page: Page) => page.getByPlaceholder('Search title or key')
const chart = (page: Page) => page.getByTestId('timeline-scroll')
const column = (page: Page, name: string) =>
  page
    .locator('[data-board-column]')
    .filter({ has: button(page, 'Collapse ' + name) })

async function open(
  page: Page,
  book: string,
  story: Story,
  theme = 'light',
  density = 'comfortable',
  locale = 'en',
) {
  await page.goto(
    book +
      '/iframe.html?viewMode=story&embed=true&autoplay=false&id=pages-work-items--' +
      story +
      '&args=theme:' +
      theme +
      ';density:' +
      density +
      ';locale:' +
      locale,
  )
  const root = page.locator('#storybook-root')
  const scope = root.locator('[data-theme]')
  await scope.waitFor()
  await expect(scope).toHaveAttribute('data-theme', theme)
  await expect(scope).toHaveAttribute('data-density', density)
  await expect(root.locator('[lang]')).toHaveAttribute('lang', locale)
  await shown(page, story)
  return scope
}

async function shown(page: Page, story: Story) {
  const part = {
    table: 'tr[data-index="1"]',
    grouped: 'tr[data-index="1"]',
    gantt: '[data-timeline-bar-face]',
    board: '[data-board-card]',
    calendar: '[data-calendar-bar]',
  }[story]
  // The view is loaded when it is shown, and a busy machine can take seconds.
  await page.locator(part).first().waitFor()
}

async function begin(page: Page, book: string, story: Story = 'table') {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, book, story)
}

async function box(target: Locator) {
  const found = await target.boundingBox()
  if (!found) throw Error('Missing box')
  return found
}

async function openItem(page: Page, index = 1) {
  await cell(page, index, 'title').getByRole('button').click()
  const drawer = page.getByRole('dialog')
  await expect(drawer).toBeVisible()
  await settled(drawer)
  return drawer
}

async function rename(page: Page, title: string) {
  const target = cell(page, 1, 'title')
  // The free part of the cell, not the link.
  const { width, height } = await box(target)
  await target.click({ position: { x: width - 60, y: height / 2 } })
  await page.keyboard.press('F2')
  const editor = table(page).getByRole('textbox')
  await expect(editor).toBeFocused()
  await editor.fill(title)
  await page.keyboard.press('Enter')
  await expect(editor).toHaveCount(0)
}

export async function workItemPicture(
  page: Page,
  book: string,
  state: (typeof workItemPictures)[number],
  theme: string,
  density: string,
  locale: string,
  ready?: (scope: Locator) => Promise<void>,
) {
  const narrow = state === 'narrow'
  await page.setViewportSize({
    width: narrow ? 700 : 1440,
    height: narrow ? 760 : 900,
  })
  const story =
    state === 'drawing'
      ? 'gantt'
      : state === 'gantt' || state === 'board' || state === 'calendar'
        ? state
        : 'table'
  const scope = await open(page, book, story, theme, density, locale)
  if (state === 'bugs') {
    const name = locale === 'en' ? 'Bugs' : '缺陷'
    await page.getByRole('link', { name, exact: true }).click()
    await expect(
      page.getByRole('heading', { level: 1, name, exact: true }),
    ).toBeVisible()
    await shown(page, 'table')
  }
  if (state === 'drawer' || state === 'bugs') {
    await page.locator('tr[data-index="1"] th').getByRole('button').click()
    const drawer = page.getByRole('dialog')
    await expect(drawer).toBeVisible()
    await settled(drawer)
    await expect(drawer.locator('[data-composer-text]')).toBeVisible()
  }
  if (state === 'drawing') {
    // From the empty row below the bar of five days.
    const { x, y, width, height } = await box(barOf(page, 7))
    const { y: top } = await box(barOf(page, 6))
    const middle = 2 * y - top + height / 2
    await page.mouse.move(x + width * 0.3, middle)
    await page.mouse.down()
    await page.mouse.move(x + width * 0.5, middle)
    await page.mouse.move(x + width * 1.1, middle)
    await expect(page.locator('[data-schedule-draft]')).toBeVisible()
  } else await page.mouse.move(0, 0)
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await ready?.(scope)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(narrow ? 700 : 1440)
  return scope
}

async function renaming(page: Page, book: string) {
  await begin(page, book)
  const title = cell(page, 1, 'title')
  await rename(page, 'Refresh the start page')
  await expect(title).toHaveText('Refresh the start page')
  await expect(title).not.toHaveAttribute('aria-busy', 'true')
  await expect(row(page, 1)).toHaveAttribute('aria-busy', 'false')
  await expect(table(page)).toBeFocused()
  // An undo waits for the save, so press again until it was taken.
  await expect(async () => {
    await page.keyboard.press('ControlOrMeta+z')
    await expect(title).toHaveText(second, { timeout: 1000 })
  }).toPass()
}

async function refusing(page: Page, book: string) {
  await begin(page, book)
  const title = cell(page, 1, 'title')
  await rename(page, 'fail')
  await expect(title).toHaveAttribute('aria-invalid', 'true')
  await expect(title).toHaveText(second)
  await expect(page.getByRole('tooltip')).toHaveText('This title is reserved')
}

async function fields(page: Page, book: string) {
  await begin(page, book)
  const drawer = await openItem(page)
  await button(drawer, /^Edit Status\b/).click()
  await page.getByRole('option', { name: 'Blocked', exact: true }).click()
  await expect(button(drawer, 'Edit Status Blocked')).toBeVisible()
  await expect(cell(page, 1, 'status')).toHaveText('Blocked')

  // Several labels are one change, which the closing list sends.
  const tags = cell(page, 1, 'labels')
  const before = await tags.textContent()
  await button(drawer, /^Edit Labels\b/).click()
  const options = page.getByRole('option')
  for (const index of [0, 1]) await options.nth(index).click()
  await expect(tags).toHaveText(before ?? '')
  await page.keyboard.press('Escape')
  await expect(options).toHaveCount(0)
  await expect(tags).not.toHaveText(before ?? '')
  await expect(drawer).toBeVisible()

  const estimate = drawer.getByRole('textbox', {
    name: 'Estimate',
    exact: true,
  })
  const face = button(drawer, /^Edit Estimate\b/)
  async function change(value: string) {
    await face.click()
    await expect(estimate).toBeFocused()
    await estimate.fill(value)
  }
  await change('12.5')
  await page.keyboard.press('Enter')
  await expect(face).toBeFocused()
  await expect(face).toHaveAccessibleName('Edit Estimate 12.5 h')
  await expect(cell(page, 1, 'estimate')).toHaveText('12.5 h')
  await expect(cell(page, 1, 'estimate')).not.toHaveAttribute(
    'aria-busy',
    'true',
  )

  await change('40')
  await page.keyboard.press('Escape')
  await expect(face).toBeFocused()
  await expect(face).toHaveAccessibleName('Edit Estimate 12.5 h')
  await expect(drawer).toBeVisible()

  await change('soon')
  await page.keyboard.press('Enter')
  await expect(estimate).toBeFocused()
  await expect(estimate).toHaveAttribute('aria-invalid', 'true')

  // Leaving with a text that is not valid keeps the old one.
  await drawer.getByRole('tab', { name: 'Activity', exact: true }).click()
  await drawer.getByRole('tab', { name: 'Details', exact: true }).click()
  await expect(face).toHaveAccessibleName('Edit Estimate 12.5 h')

  await change('6')
  await drawer.getByRole('tab', { name: 'Activity', exact: true }).click()
  await drawer.getByRole('tab', { name: 'Details', exact: true }).click()
  await expect(face).toHaveAccessibleName('Edit Estimate 6 h')
  await expect(cell(page, 1, 'estimate')).toHaveText('6 h')
}

async function heading(page: Page, book: string) {
  await begin(page, book)
  const drawer = await openItem(page)
  const pencil = button(drawer, 'Edit title')
  const editor = drawer.getByRole('textbox', { name: 'Title', exact: true })
  const title = drawer.getByRole('heading', { level: 2 })
  await pencil.click()
  await expect(editor).toBeFocused()
  await editor.fill('Draft')
  await page.keyboard.press('Escape')
  await expect(pencil).toBeFocused()
  await expect(title).toHaveText(second)

  await page.keyboard.press('Enter')
  await expect(editor).toBeFocused()
  await editor.fill(' ')
  await page.keyboard.press('Enter')
  await expect(editor).toBeFocused()
  await expect(drawer.getByText('Enter a title', { exact: true })).toBeVisible()

  await editor.fill('Refresh the start page')
  await page.keyboard.press('Enter')
  await expect(pencil).toBeFocused()
  await expect(title).toHaveText('Refresh the start page')
  await expect(cell(page, 1, 'title')).toHaveText('Refresh the start page')
}

async function leaving(page: Page, book: string) {
  await begin(page, book)
  const drawer = await openItem(page)
  await button(drawer, 'Edit title').click()
  await drawer.getByRole('textbox', { name: 'Title', exact: true }).fill('fail')
  await page.keyboard.press('Enter')
  await button(drawer, 'Close').click()
  await expect(page.locator('[data-toast]')).toContainText(
    'This title is reserved',
  )
  await expect(cell(page, 1, 'title')).toHaveAttribute('aria-invalid', 'true')
  await openItem(page)
  await expect(
    drawer.getByText('This title is reserved', { exact: true }),
  ).toBeVisible()
  await expect(drawer.getByRole('heading', { level: 2 })).toHaveText(second)
}

async function closing(page: Page, book: string) {
  await begin(page, book)
  const drawer = await openItem(page)
  await expect(drawer).toHaveAccessibleName('WEB-1002 ' + second)
  await button(drawer, 'Close').click()
  await expect(drawer).toHaveCount(0)
  await expectActive(table(page), cell(page, 1, 'title'))
}

async function creating(page: Page, book: string) {
  await begin(page, book)
  await button(page, 'New item').click()
  const drawer = page.getByRole('dialog')
  await expect(drawer).toHaveAccessibleName('WEB-1069 Untitled')
  await expect(cell(page, 0, 'title')).toHaveText('Untitled')
  await expect(cell(page, 1, 'title')).toHaveText('Ship weekly reports')
}

async function bulk(page: Page, book: string) {
  // Keep success toasts on screen so a busy machine cannot dismiss them early.
  await page.addInitScript(() => {
    window.setTimeout = new Proxy(window.setTimeout, {
      apply: (start, scope, [run, delay, ...rest]: unknown[]): unknown =>
        Reflect.apply(start, scope, [
          run,
          Number(delay) >= 6000 ? 600000 : delay,
          ...rest,
        ]),
    })
  })
  await begin(page, book)
  for (const index of [0, 1]) {
    const select = row(page, index).getByRole('checkbox')
    await select.click()
    await expect(select).toBeChecked()
  }
  const bar = page.getByRole('toolbar').filter({ hasText: '2 selected' })
  await button(bar, 'Mark done').click()
  await expect(cell(page, 0, 'status')).toHaveText('Done')
  await expect(cell(page, 1, 'status')).toHaveText('Done')
  await expect(
    page.locator('[data-toast]').filter({ hasText: '2 items changed' }),
  ).toBeVisible()
  await expect(bar).toHaveCount(0)

  // A row that is checked during the change stays checked.
  await row(page, 0).getByRole('checkbox').click()
  const done = button(
    page.getByRole('toolbar').filter({ hasText: '1 selected' }),
    'Mark done',
  )
  const other = await row(page, 2).getByRole('checkbox').elementHandle()
  // Both presses come before the answer, however slow the machine is.
  await done.evaluate(async (el, next) => {
    ;(el as HTMLElement).click()
    await Promise.resolve()
    ;(next as HTMLElement).click()
  }, other)
  await expect(
    page.locator('[data-toast]').filter({ hasText: '1 item changed' }),
  ).toHaveCount(1)
  await expect(bar).toBeVisible()
}

async function switching(page: Page, book: string) {
  await begin(page, book)
  await search(page).fill('WEB-1004')
  await expect(row(page, 1)).toHaveCount(0)
  await expect(cell(page, 0, 'title')).toContainText('Keep weekly reports')
  await tab(page, 'Board').click()
  await expect(page.locator('[data-board-card]')).toHaveCount(1)
  await expect(page.locator('[data-board-card]')).toContainText('WEB-1004')
  await expect(search(page)).toHaveValue('WEB-1004')
  await tab(page, 'Gantt').click()
  await expect(cell(page, 0, 'title')).toContainText('Keep weekly reports')
  await expect(row(page, 1)).toHaveCount(0)
  await expect(search(page)).toHaveValue('WEB-1004')
}

async function planning(page: Page, book: string) {
  await begin(page, book, 'gantt')
  const frame = page.locator('[data-chart-frame]')
  const start = await box(frame)
  expect(start.y + start.height).toBeGreaterThan(860)
  await page.setViewportSize({ width: 1440, height: 700 })
  await expect
    .poll(async () => (await box(frame)).height)
    .toBeCloseTo(start.height - 200, 0)
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect
    .poll(async () => (await box(frame)).height)
    .toBeCloseTo(start.height, 0)
  await expect(
    chart(page).locator('[data-timeline-today]').first(),
  ).toBeInViewport()

  // Five days from December 17. Three days later the weekend moves the end.
  const bar = page.locator(
    '[data-timeline-row][data-index="7"] [data-timeline-bar-face]',
  )
  await expect(bar).toBeInViewport()
  const { x, y, width, height } = await box(bar)
  const from = { x: x + width / 2, y: y + height / 2 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 20, from.y)
  await page.mouse.move(from.x + (width / 5) * 3, from.y, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await box(bar)).x).toBeGreaterThan(x + 100)
  // Letting go of a bar is no press on it.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await tab(page, 'Table').click()
  await expect(cell(page, 7, 'schedule')).toHaveText('Dec 21 → Dec 23')
  await tab(page, 'Gantt').click()
  // The end alone, by its handle. The item stays closed as well.
  await bar.hover()
  const handle = await box(bar.locator('[data-schedule-part="end"]'))
  const end = {
    x: handle.x + handle.width / 2,
    y: handle.y + handle.height / 2,
  }
  await page.mouse.move(end.x, end.y)
  await page.mouse.down()
  await page.mouse.move(end.x + 20, end.y)
  await page.mouse.move(end.x + width / 5, end.y, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await tab(page, 'Table').click()
  await expect(cell(page, 7, 'schedule')).toHaveText('Dec 21 → Dec 24')
}

async function moving(page: Page, book: string) {
  await begin(page, book, 'board')
  const card = page.locator('[data-board-card]').filter({ hasText: 'WEB-1001' })
  await expect(column(page, 'Planned')).toContainText('14')
  const from = await box(card)
  const to = await box(column(page, 'In progress'))
  const start = { x: from.x + from.width / 3, y: from.y + from.height / 3 }
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + 20, start.y)
  await page.mouse.move(to.x + to.width / 2, start.y + 10, { steps: 6 })
  await expect(page.locator('[data-board-drop=line]')).toBeVisible()
  await page.mouse.up()
  await expect(column(page, 'Planned')).toContainText('13')
  await expect(column(page, 'In progress')).toContainText('14')
  await tab(page, 'Table').click()
  await expect(cell(page, 0, 'status')).toHaveText('In progress')
}

async function numbers(page: Page, book: string) {
  await begin(page, book, 'grouped')
  await expect(row(page, 0)).toContainText('Planned')
  await expect(cell(page, 1, 'number')).toHaveText('1')
  await expect(row(page, 15)).toContainText('In progress')
  await expect(cell(page, 16, 'number')).toHaveText('15')
}

const chunk = /\/table-view-[^/]*\.js$/

async function failing(page: Page, book: string) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.route(chunk, (route) => route.abort())
  await page.goto(
    book +
      '/iframe.html?viewMode=story&embed=true&autoplay=false&id=pages-work-items--table',
  )
  await expect(
    page.getByText('Couldn’t load this view', { exact: true }),
  ).toBeVisible()
  await page.unroute(chunk)
  await button(page, 'Try again').click()
  await expect(cell(page, 1, 'title')).toHaveText(second)
}

// Bugs have fields that requirements do not have, and no schedule.
async function types(page: Page, book: string) {
  await begin(page, book)
  await expect(tab(page, 'Gantt')).toBeVisible()
  await page.getByRole('link', { name: 'Bugs', exact: true }).click()
  const bug = (column: string) =>
    row(page, 1).locator(
      '[aria-colindex="' +
        String(
          ['Status', 'Severity', 'Assignee', 'Reviewers', 'Found on'].indexOf(
            column,
          ) + 3,
        ) +
        '"]',
    )
  await expect(tab(page, 'Gantt')).toHaveCount(0)
  await expect(
    page.getByRole('columnheader', { name: 'Severity', exact: true }),
  ).toBeVisible()
  await expect(bug('Severity')).toHaveText('Medium')

  // One date: a day in the calendar is the whole answer.
  const found = bug('Found on')
  await found.click()
  await page.keyboard.press('Enter')
  const day = page.getByRole('dialog').getByRole('textbox')
  await expect(day).toHaveCount(1)
  await day.fill('2026-12-01')
  await page.keyboard.press('Enter')
  await expect(found).toHaveText('Dec 1')

  const drawer = await openItem(page)
  await expect(drawer.getByText('Due date', { exact: true })).toHaveCount(0)
  await expect(button(drawer, 'Edit Found on Dec 1')).toBeVisible()
  await expect(button(drawer, /^Edit Fix confidence/)).toHaveCount(0)
  const regression = button(drawer, /^Edit Regression/)
  await regression.click()
  await page.getByRole('option', { name: 'Yes', exact: true }).click()
  await expect(regression).toHaveAccessibleName('Edit Regression Yes')
  await expect(regression).toBeFocused()

  // A field that is required offers no way to empty it.
  await button(drawer, 'Edit Severity Medium').click()
  await expect(page.getByRole('option')).toHaveCount(3)
  await expect(button(page, 'Clear')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(button(drawer, 'Edit Severity Medium')).toBeFocused()
  const reviewers = button(drawer, 'Edit Reviewers Jamie Lewis')
  await reviewers.click()
  await page.getByRole('option', { name: /Jamie Lewis/ }).click()
  await expect(
    page.getByText('Reviewers cannot be empty', { exact: true }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(reviewers).toBeFocused()

  const address = drawer.getByRole('link', { name: /^https:/ })
  await expect(address).toHaveAttribute('rel', /noopener/)
  await expect(address).toHaveAttribute('target', '_blank')
  await button(drawer, /^Edit Report/).click()
  const report = drawer.getByRole('textbox', { name: 'Report', exact: true })
  await report.fill('javascript:alert(1)')
  await page.keyboard.press('Enter')
  await expect(report).toHaveAttribute('aria-invalid', 'true')
  await report.fill('https://aster.example/reports/1')
  await page.keyboard.press('Enter')
  await expect(address).toHaveText('https://aster.example/reports/1')
  // An empty text clears a field that is not required, once the save is over.
  await expect(async () => {
    await button(drawer, /^Edit Report/).click()
    await expect(report).toBeFocused({ timeout: 500 })
  }).toPass()
  await report.fill(' ')
  await page.keyboard.press('Enter')
  await expect(address).toHaveCount(0)
  await expect(drawer.getByText('To fill in', { exact: true })).toHaveCount(1)
}

// A card shows a yes by the name of its field, and a new card takes the values of its column.
async function flags(page: Page, book: string) {
  await begin(page, book, 'board')
  await page.getByRole('link', { name: 'Bugs', exact: true }).click()
  await expect(tab(page, 'Gantt')).toHaveCount(0)
  const card = (key: string) =>
    page.locator('[data-board-card]').filter({ hasText: key })
  await expect(card('WEB-1001')).toContainText('Regression')
  await expect(card('WEB-1002')).toContainText('15%')
  await expect(card('WEB-1002')).not.toContainText('Regression')

  await button(page, 'Group').click()
  await page.getByRole('option', { name: 'Regression', exact: true }).click()
  await page.keyboard.press('Escape')
  const yes = column(page, 'Yes')
  await expect(yes).toBeVisible()
  await yes.getByRole('button', { name: /^New item/ }).click()
  await expect(
    button(page.getByRole('dialog'), 'Edit Regression Yes'),
  ).toBeVisible()
}

// What a range holds comes back when it is pasted.
async function pasting(page: Page, book: string) {
  await begin(page, book)
  const from = cell(page, 1, 'schedule')
  const to = cell(page, 2, 'schedule')
  const text = (await from.textContent()) ?? ''
  await expect(to).not.toHaveText(text)
  await from.click()
  const browser = page.context().browser()?.browserType().name() ?? ''
  const paste = await transfer(page, browser, 'copy')
  await to.click()
  await paste()
  await expect(to).toHaveText(text)
}

const barOf = (page: Page, row: number) =>
  page.locator(
    '[data-timeline-row][data-index="' +
      String(row) +
      '"] [data-timeline-bar-face]',
  )

// An item without dates gets its first ones in its empty row.
async function drawing(page: Page, book: string) {
  await begin(page, book, 'gantt')
  const line = (index: number) =>
    page.locator('[data-timeline-row][data-index="' + String(index) + '"]')
  const ghost = page.locator('[data-timeline-ghost-face]')
  const plan = page.getByRole('grid', { name: 'Plan Gantt' })
  const picker = page.getByRole('dialog')
  const start = page.getByRole('textbox', { name: 'Start' })
  const end = page.getByRole('textbox', { name: 'End' })
  // Five days from December 17.
  const { x, width } = await box(barOf(page, 7))
  const day = width / 5
  const at = (days: number) => x + day * (days + 0.5)
  const { y, height } = await box(line(8))
  const middle = y + height / 2
  await expect(
    line(8).getByRole('button', { name: /, no dates$/ }),
  ).toBeAttached()

  // The place of the bar follows the pointer.
  await expect(ghost).toHaveCount(0)
  await page.mouse.move(at(0), middle)
  await expect.poll(async () => (await box(ghost)).x).toBeCloseTo(x, 0)
  await page.mouse.move(at(1), middle)
  await expect.poll(async () => (await box(ghost)).x).toBeCloseTo(x + day, 0)
  await page.mouse.down()
  await page.mouse.move(at(2), middle)
  await page.mouse.move(at(5), middle, { steps: 4 })
  await expect(line(8)).toContainText('Dec 18 → Dec 22')
  await expect
    .poll(async () => (await box(ghost)).width)
    .toBeCloseTo(day * 5, 0)
  await page.keyboard.press('Escape')
  await expect(line(8)).not.toContainText('Dec 18')
  await page.mouse.up()
  await expect(barOf(page, 8)).toHaveCount(0)
  await expect(picker).toHaveCount(0)

  // Backwards as well. The weekend is no start.
  await page.mouse.move(at(6), middle)
  await page.mouse.down()
  await page.mouse.move(at(5), middle)
  await page.mouse.move(at(3), middle, { steps: 4 })
  await expect(line(8)).toContainText('Dec 21 → Dec 23')
  await page.mouse.up()
  const bar = barOf(page, 8)
  await expect.poll(async () => (await box(bar)).x).toBeCloseTo(x + day * 4, 0)
  await expect(picker).toHaveCount(0)
  await expect(plan).toBeFocused()

  // A press asks for the end. Without one there are no dates.
  const last = line(17)
  await last.scrollIntoViewIfNeeded()
  const low = await box(last)
  await page.mouse.click(at(0), low.y + low.height / 2)
  await expect(start).toHaveValue('2026-12-17')
  await expect(end).toBeFocused()
  await expect(picker.getByRole('alert')).toHaveCount(0)
  await expect(ghost).toBeVisible()
  // The next press only closes the picker, also in the row that it belongs to.
  await page.mouse.click(at(4), low.y + low.height / 2)
  await expect(picker).toHaveCount(0)
  await expect(plan).toBeFocused()
  await expect(barOf(page, 17)).toHaveCount(0)
  // By keyboard nothing is chosen yet, nor by a click without a pointer.
  await last.getByRole('button').dispatchEvent('click')
  await expect(start).toBeFocused()
  await expect(start).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
  await page.keyboard.press('F2')
  await expect(start).toBeFocused()
  await expect(start).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
  await expect(plan).toBeFocused()
  // The row comes back into view for its picker.
  await page.mouse.move(at(0), middle)
  await page.mouse.wheel(0, 4000)
  await expect(last).not.toBeInViewport()
  await page.keyboard.press('F2')
  await expect(start).toBeFocused()
  await expect(last).toBeInViewport()
  await page.keyboard.type('2026-12-18')
  await page.keyboard.press('Enter')
  await expect(end).toBeFocused()
  await page.keyboard.type('2026-12-21')
  await page.keyboard.press('Enter')
  await expect(picker).toHaveCount(0)
  await expect(plan).toBeFocused()
  await expect(barOf(page, 17)).toBeVisible()
  await tab(page, 'Table').click()
  await expect(cell(page, 8, 'schedule')).toHaveText('Dec 21 → Dec 23')
  await expect(cell(page, 17, 'schedule')).toHaveText('Dec 18 → Dec 21')

  // The calendar gives the end after a press.
  await tab(page, 'Gantt').click()
  await expect(plan).toBeVisible()
  const next = line(26)
  await page.mouse.move(at(0), middle)
  await page.mouse.wheel(0, 600)
  await expect(next).toBeInViewport()
  async function middleOf() {
    const { y, height } = await box(next)
    return y + height / 2
  }
  await page.mouse.click(at(0), await middleOf())
  await expect(end).toBeFocused()
  await picker.getByRole('button', { name: /December 22, 2026/ }).click()
  await expect(picker).toHaveCount(0)
  await expect(barOf(page, 26)).toBeVisible()
}

// A drawn bar and its dates are right at every scale and at the edge of the view.
async function sketching(page: Page, book: string) {
  await begin(page, book, 'gantt')
  const line = page.locator('[data-timeline-row][data-index="8"]')
  const ghost = page.locator('[data-timeline-ghost-face]')
  const view = page.getByTestId('timeline-viewport')
  const dates = line.getByText(/^Dec \d+ → /)
  async function drag(from: number, to: number) {
    const { y, height } = await box(line)
    await page.mouse.move(from, y + height / 2)
    await page.mouse.down()
    await page.mouse.move(to, y + height / 2)
    await expect(dates).toBeVisible()
  }
  async function dropped() {
    await page.keyboard.press('Escape')
    await expect(
      ghost.and(page.locator('[data-schedule-draft] *')),
    ).toHaveCount(0)
    await page.mouse.up()
  }
  // From a day that the edge of the view cuts through.
  const seen = await box(view)
  const edge = seen.x + seen.width
  await drag(edge - 4, edge - 200)
  await expect
    .poll(async () => {
      const { x, width } = await box(dates)
      return x + width
    })
    .toBeLessThanOrEqual(edge + 1)
  await dropped()

  await button(page, 'Zoom out').click()
  await expect(
    page.getByRole('slider', { name: 'Time scale' }),
  ).toHaveAttribute('aria-valuetext', 'Week')
  const { x, width } = await box(barOf(page, 7))
  const day = width / 5
  await drag(x + day / 2, x + day / 2 + 5)
  await expect(dates).toHaveText('Dec 17 → Dec 17')
  await expect.poll(async () => (await box(ghost)).width).toBeCloseTo(day, 0)
  await dropped()
}

async function opening(page: Page, book: string) {
  await begin(page, book, 'gantt')
  // The same drawer as from the table, from the bar and by keyboard.
  await barOf(page, 7).click()
  const drawer = page.getByRole('dialog').filter({ hasText: 'WEB-1008' })
  await expect(drawer).toBeVisible()
  await settled(drawer)
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  const plan = page.getByRole('grid', { name: 'Plan Gantt' })
  await plan.focus()
  await page.keyboard.press('Space')
  const card = page.getByRole('dialog').filter({ hasText: 'Edit dates' })
  await expect(card).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(drawer).toBeVisible()
  await settled(drawer)
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
}

async function charting(page: Page, book: string) {
  await begin(page, book, 'gantt')
  const bar = barOf(page, 7)
  const plan = page.getByRole('grid', { name: 'Plan Gantt' })
  // Two whole months at a time. The scale follows the length.
  const zoom = page.getByRole('slider', { name: 'Time scale' })
  await expect(zoom).toHaveAttribute('aria-valuetext', 'Day')
  await button(page, 'Dates All dates').click()
  await button(page, 'Current two months').click()
  await expect(button(page, 'Dates Nov 1 → Dec 31')).toBeVisible()
  await expect(zoom).toHaveAttribute('aria-valuetext', 'Week')
  await expect(bar).toBeInViewport()
  // Another scale leaves the days in view, here today.
  const now = page.locator('[data-timeline-today]').first()
  const { x } = await box(now)
  async function stays(at: number) {
    await expect
      .poll(async () => Math.abs((await box(now)).x - at))
      .toBeLessThan(2)
  }
  await button(page, 'Zoom in').click()
  await expect(zoom).toHaveAttribute('aria-valuetext', 'Day')
  await stays(x)
  await button(page, 'Zoom out').click()
  await expect(zoom).toHaveAttribute('aria-valuetext', 'Week')
  await button(page, 'Later dates').click()
  await expect(button(page, 'Dates 2027-01-01 → 2027-02-28')).toBeVisible()
  await expect(bar).toHaveCount(0)
  // Today lies outside. The button goes there in steps of the same length.
  await button(page, 'Today').click()
  await expect(button(page, 'Dates Nov 1 → Dec 31')).toBeVisible()
  await expect(bar).toBeInViewport()

  // A short period fills the chart.
  await button(page, 'Dates Nov 1 → Dec 31').click()
  await button(page, 'This week').click()
  const { width } = await box(plan)
  const day = page.locator('[data-today]')
  await expect
    .poll(async () => (await box(day)).width)
    .toBeGreaterThan(width / 7 - 2)

  // The look stays while the view changes.
  await button(page, 'Color').click()
  await page.getByRole('menuitemradio', { name: 'Priority' }).click()
  await button(page, 'Zoom out').click()
  await expect(zoom).toHaveAttribute('aria-valuetext', 'Week')
  await tab(page, 'Table').click()
  await tab(page, 'Gantt').click()
  await expect(zoom).toHaveAttribute('aria-valuetext', 'Week')
  await button(page, 'Color: Priority').click()
  await expect(
    page.getByRole('menuitemradio', { name: 'Priority' }),
  ).toBeChecked()
  await page.keyboard.press('Escape')
  // The color never stands alone.
  await bar.hover()
  const card = page.getByRole('dialog').filter({ hasText: 'Estimate' })
  await expect(card.getByText('Priority', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await button(page, 'Show all dates').click()
  await expect(button(page, 'Dates All dates')).toBeFocused()

  // Also over several scales, one right after the other.
  const { x: before } = await box(now)
  await zoom.focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(zoom).toHaveAttribute('aria-valuetext', 'Quarter')
  await stays(before)
}

async function dating(page: Page, book: string) {
  await begin(page, book, 'calendar')
  const today = page.locator('[aria-current=date]')
  const drawer = page.getByRole('dialog').filter({ hasText: 'WEB-' })
  await page.locator('[data-calendar-bar]').first().click()
  await expect(drawer).toBeVisible()
  await settled(drawer)
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(today).toBeFocused()
  // A new item starts on the day where a person asked for it. February has none yet.
  await button(page, 'Later dates').click()
  await button(page, 'Later dates').click()
  const month = page.getByText('February 2027', { exact: true })
  await expect(month).toBeVisible()
  await button(page, /^Tuesday, February 9, 2027, /).click()
  const list = page.getByRole('dialog', { name: /February 9, 2027/ })
  await button(list, 'New item').click()
  await expect(drawer).toContainText('WEB-1069')
  await expect(drawer).toContainText('2027-02-09')
  await settled(drawer)
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  // A drop saves the dates as the other views show them.
  const bar = page.locator('[data-calendar-bar]')
  await expect(bar).toHaveAccessibleName('Untitled, 2027-02-09, Planned')
  const from = await box(bar)
  const to = await box(button(page, /^Wednesday, February 17, 2027, /))
  await page.mouse.move(from.x + 40, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + 10, to.y + 60)
  await page.mouse.move(to.x + 12, to.y + 60)
  await page.mouse.up()
  await expect(bar).toHaveAccessibleName('Untitled, 2027-02-17, Planned')
  await tab(page, 'Table').click()
  await expect(cell(page, 0, 'title')).toHaveText('Untitled')
  await expect(cell(page, 0, 'schedule')).toContainText('2027-02-17')
  // Its month stays while the person looks at another view.
  await tab(page, 'Calendar').click()
  await expect(month).toBeVisible()
}

export const workItemFlows = {
  renaming,
  refusing,
  fields,
  types,
  flags,
  pasting,
  heading,
  leaving,
  closing,
  creating,
  bulk,
  switching,
  planning,
  drawing,
  sketching,
  opening,
  charting,
  moving,
  numbers,
  failing,
  dating,
}
