import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'

const bars = (scope: Locator) => scope.locator('[data-calendar-bar]')
const bar = (scope: Locator, name: RegExp) =>
  bars(scope).and(scope.getByRole('button', { name }))
const day = (scope: Locator, name: RegExp) =>
  scope.locator('[aria-haspopup=dialog]').and(scope.getByLabel(name))
async function month(page: Page, book: string, height = 760) {
  await page.setViewportSize({ width: 1312, height })
  return openForm(page, book, 'calendar--month')
}
// One day, and it may move.
const small = /^Release checklist.*, Dec 3, In progress$/

async function middle(target: Locator) {
  await expect(target).toBeVisible()
  const box = await target.boundingBox()
  if (!box) throw Error('Missing part of the calendar')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box }
}
async function lift(page: Page, target: Locator) {
  const { x, y } = await middle(target)
  await page.mouse.move(x, y)
  await page.mouse.down()
}
async function over(page: Page, target: Locator) {
  const { x, y } = await middle(target)
  // At once, as a quick hand does it, and onto another bar.
  await page.mouse.move(x, y + 60)
}

async function moving(page: Page, book: string) {
  // Even where the day has no line left.
  const scope = await month(page, book, 600)
  await expect(bar(scope, small)).toHaveCount(1)
  const before = await bars(scope).count()
  await lift(page, bar(scope, small))
  await over(page, day(scope, /December 22, 2026/))
  // The old place stays until the drop.
  await expect(bars(scope)).toHaveCount(before + 1)
  await expect(bar(scope, /, Dec 22, In progress$/)).toHaveCount(1)
  await expect(bar(scope, small)).toHaveCount(1)
  await page.mouse.up()
  await expect(bars(scope)).toHaveCount(before)
  await expect(bar(scope, small)).toHaveCount(0)
  await expect(bar(scope, /, Dec 22, In progress$/)).toHaveCount(1)
  // A drop is no click.
  await expect(scope.locator('[data-calendar-bar][aria-current]')).toHaveCount(
    0,
  )
}

async function resizing(page: Page, book: string) {
  const scope = await month(page, book)
  const { box, y } = await middle(bar(scope, small))
  await page.mouse.move(box.x + box.width - 2, y)
  await page.mouse.down()
  await over(page, day(scope, /December 9, 2026/))
  await page.mouse.up()
  // It goes on in the next week.
  await expect(
    bar(scope, /^Release.*, Dec 3 → Dec 9, In progress$/),
  ).toHaveCount(2)
  const end = await middle(
    bar(scope, /^Release.*, Dec 3 → Dec 9, In progress$/).last(),
  )
  await page.mouse.move(end.box.x + end.box.width - 2, end.y)
  await page.mouse.down()
  // The end stops at the start.
  await over(page, day(scope, /December 1, 2026/))
  await page.mouse.up()
  await expect(bar(scope, small)).toHaveCount(1)
}

async function giving(page: Page, book: string) {
  const scope = await month(page, book)
  const before = await bars(scope).count()
  await lift(page, bar(scope, small))
  await over(page, day(scope, /December 22, 2026/))
  await expect(bars(scope)).toHaveCount(before + 1)
  await page.keyboard.press('Escape')
  await expect(bars(scope)).toHaveCount(before)
  await page.mouse.up()
  await expect(bar(scope, small)).toHaveCount(1)
  // Letting go over the bar after giving up is no click on it.
  const old = await middle(bar(scope, small))
  await lift(page, bar(scope, small))
  await over(page, day(scope, /December 22, 2026/))
  await page.mouse.move(old.x, old.y)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(bar(scope, small)).not.toHaveAttribute('aria-current')
  // The button goes up outside of the calendar.
  await lift(page, bar(scope, small))
  await over(page, day(scope, /December 22, 2026/))
  await expect(bars(scope)).toHaveCount(before + 1)
  await page.mouse.move(-20, 300)
  await page.mouse.up()
  await over(page, day(scope, /December 23, 2026/))
  await expect(bars(scope)).toHaveCount(before)
  await expect(bar(scope, small)).toHaveCount(1)
}

// A trembling hand still clicks.
async function clicking(page: Page, book: string) {
  const scope = await month(page, book)
  const before = await bars(scope).count()
  const { x, y } = await middle(bar(scope, small))
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 2, y + 1)
  await page.mouse.up()
  await expect(bar(scope, small)).toHaveAttribute('aria-current', 'true')
  await over(page, day(scope, /December 22, 2026/))
  await expect(bars(scope)).toHaveCount(before)
}

async function locked(page: Page, book: string) {
  const scope = await openForm(page, book, 'calendar--locked')
  const before = await bars(scope).count()
  await lift(page, bar(scope, small))
  await over(page, day(scope, /December 22, 2026/))
  await expect(bars(scope)).toHaveCount(before)
  await page.mouse.up()
  await expect(bar(scope, small)).toHaveCount(1)
  await day(scope, /December 22, 2026/).click()
  const list = page.getByRole('dialog')
  await expect(list).toBeVisible()
  await expect(list.getByRole('button', { name: 'New item' })).toHaveCount(0)
}

async function crowded(page: Page, book: string) {
  const scope = await month(page, book)
  const more = scope.getByRole('button', { name: '4 more' })
  await more.click()
  const list = page.getByRole('dialog')
  await expect(list).toHaveAccessibleName(/December 10, 2026/)
  const hidden = list.getByRole('button', { name: /^WEB-1042/ })
  await expect(hidden).toHaveCount(1)
  await hidden.click()
  await expect(list).toHaveCount(0)
  await expect(more).toBeFocused()
}

async function creating(page: Page, book: string) {
  const scope = await month(page, book)
  const { x, y } = await middle(day(scope, /December 7, 2026/))
  await page.mouse.move(x, y + 60)
  const add = scope.getByRole('button', { name: /^New item on .*December 7/ })
  await expect(add).toHaveCSS('opacity', '1')
  await add.click()
  await expect(page.getByTestId('created')).toHaveText('2026-12-07')
}

async function fitting(page: Page, book: string) {
  const scope = await month(page, book, 1200)
  // Every item of the most crowded day has a line.
  await expect(scope.getByRole('button', { name: /^\d+ more$/ })).toHaveCount(0)
  await page.setViewportSize({ width: 1312, height: 500 })
  await expect(
    scope.getByRole('button', { name: /^\d+ more$/ }).first(),
  ).toBeVisible()
}

export const calendarFlows = {
  moving,
  resizing,
  giving,
  clicking,
  locked,
  crowded,
  creating,
  fitting,
}

export const calendarPictures = [
  'month',
  'week',
  'narrow',
  'list',
  'dragging',
] as const
export async function calendarPicture(
  page: Page,
  book: string,
  state: (typeof calendarPictures)[number],
  theme: string,
  density: string,
  locale: string,
) {
  await page.setViewportSize({
    width: state === 'narrow' ? 480 : 1312,
    height: 760,
  })
  const story = state === 'week' || state === 'narrow' ? state : 'month'
  const scope = await openForm(
    page,
    book,
    'calendar--' + story,
    theme,
    density,
    locale,
  )
  await expect(bars(scope).first()).toBeVisible()
  if (state === 'list') {
    await scope.getByRole('button', { name: /^(?:4 more|还有 4 项)$/ }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.mouse.move(0, 0)
  }
  if (state === 'dragging') {
    const before = await bars(scope).count()
    await lift(page, bar(scope, /(?:, Dec 3, |，12 月 3 日，)/))
    await over(page, day(scope, /December 22, 2026|2026年12月22日/))
    await expect(bars(scope)).toHaveCount(before + 1)
  }
  return scope
}
