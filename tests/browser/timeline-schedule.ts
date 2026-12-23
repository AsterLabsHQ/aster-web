import { expect, type Locator, type Page } from '@playwright/test'
import { expectActive } from './grid-editing'

export async function scheduleStory(
  page: Page,
  storybook: string,
  theme: string,
  density: string,
  locale: string,
) {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(
    storybook +
      '/iframe.html?viewMode=story&embed=true&id=ui-timeline--reschedule&args=theme:' +
      theme +
      ';density:' +
      density +
      ';locale:' +
      locale,
  )
  await expect(face(page)).toBeVisible()
}

function face(page: Page, row = 0) {
  return page.locator(
    '[data-timeline-row][data-index="' +
      String(row) +
      '"] [data-timeline-bar-face]',
  )
}
function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}
function strip(page: Page) {
  return page.getByRole('region', { name: 'Schedule changes' })
}

async function expectPaneFocus(page: Page, visible: boolean) {
  const pane = page.getByRole('grid', { name: 'Plan Gantt' })
  await expect(pane).toBeFocused()
  await expect
    .poll(() => pane.evaluate((node) => node.matches(':focus-visible')))
    .toBe(visible)
}

async function pressAction(page: Page, name: 'Cancel' | 'Apply') {
  await page.keyboard.press('Tab')
  for (const stripId of [
    'grid-horizontal-strip',
    'timeline-horizontal-strip',
  ]) {
    if (
      await page.getByTestId(stripId).evaluate((node) => node.matches(':focus'))
    )
      await page.keyboard.press('Tab')
  }
  await expect(button(page, 'Changes')).toBeFocused()
  await page.keyboard.press('Tab')
  if (name === 'Apply') await page.keyboard.press('Tab')
  await expect(button(page, name)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(strip(page)).toHaveCount(0)
  await expectPaneFocus(page, true)
}

async function box(target: Pick<Locator, 'boundingBox'>) {
  const rect = await target.boundingBox()
  if (!rect) throw Error('Missing schedule target')
  return rect
}
async function hold(
  page: Page,
  dx: number,
  part: 'bar' | 'start' | 'end' = 'bar',
) {
  const bar = face(page)
  const { x, y, width, height } = await box(bar)
  const start =
    x + (part === 'bar' ? width / 2 : part === 'start' ? 1 : width - 1)
  await page.mouse.move(start, y + height / 2, { steps: 3 })
  await page.mouse.down()
  await page.mouse.move(start + dx, y + height / 2)
  await expect(page.locator('[data-schedule-draft]')).toBeVisible()
}
async function move(page: Page) {
  const before = await box(face(page))
  await hold(page, before.width / 5)
  await page.mouse.up()
  await page.mouse.move(0, 0)
  return before
}

export async function prepareSchedule(
  page: Page,
  state: 'drag' | 'review' | 'changes' | 'failed',
  locale: string,
) {
  const english = locale === 'en'
  if (state === 'failed')
    await button(page, english ? 'Fail next preview' : '使下次预览失败').click()
  if (state === 'drag') {
    await hold(page, ((await box(face(page))).width * 2) / 5)
    await expect(page.locator('[data-schedule-old]')).toBeVisible()
    return
  }
  await move(page)
  const region = page.getByRole('region', {
    name: english ? 'Schedule changes' : '排期变更',
  })
  await expect(region).toBeVisible()
  if (state === 'failed')
    await expect(region).toContainText(english ? 'Could not check' : '无法检查')
  else await expect(page.locator('[data-proposed]')).toHaveCount(3)
  if (state === 'changes') {
    await button(page, english ? 'Changes' : '变更项').click()
    await page.mouse.move(0, 0)
    await expect(page.getByRole('dialog')).toContainText(
      english ? 'Follows' : '跟随',
    )
  }
}

export async function checkDragging(page: Page) {
  const bar = face(page)
  const original = await bar.elementHandle()
  const before = await box(original)
  const day = before.width / 5
  const link = page.locator('path[data-dependency="link-0-1"]')
  const path = await link.getAttribute('d')
  if (path === null) throw Error('Missing dependency')
  await hold(page, day)
  await expect
    .poll(async () => (await box(original)).x)
    .toBeCloseTo(before.x + day)
  expect(await page.evaluate(() => document.getSelection()?.toString())).toBe(
    '',
  )
  await expect(
    page.getByText('Dec 3 → Dec 7', { exact: true }).first(),
  ).toBeVisible()
  await expect.poll(() => link.getAttribute('d')).not.toBe(path)
  await expect(strip(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect.poll(() => box(original)).toEqual(before)
  await original.dispose()
  await expect(link).toHaveAttribute('d', path)
  await expect(strip(page)).toHaveCount(0)

  await hold(page, day, 'start')
  await page.mouse.up()
  await expect(bar).toHaveAccessibleName(/starts Dec 3, ends Dec 6/)
  await expectPaneFocus(page, false)
  await expect(strip(page)).toHaveCount(0)
  await hold(page, day * 2, 'end')
  await page.mouse.up()
  await expect(strip(page)).toContainText('Items moving: 3')
  await expectPaneFocus(page, false)
  await button(page, 'Apply').click()
  await expect(bar).toHaveAccessibleName(/starts Dec 3, ends Dec 8/)
  await expectPaneFocus(page, false)
  await expect(face(page, 1)).toHaveAccessibleName(/starts Dec 10, ends Dec 14/)
  await expect(page.locator('[data-schedule-old]')).toHaveCount(0)
}

export async function checkPicking(page: Page) {
  const pane = page.getByRole('grid', { name: 'Plan Gantt' })
  const { x, y, width, height } = await box(face(page))
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width / 2 + 3, y + height / 2)
  await page.mouse.up()
  await button(page, 'Edit dates').click()
  const start = page.getByRole('textbox', { name: 'Start' })
  await expect(start).toBeFocused()
  await expect(face(page)).toHaveCSS('outline-width', '2px')
  await expect(start).toHaveValue('2026-12-02')
  await start.fill('2026-12-04')
  await page.keyboard.press('Escape')
  await expectPaneFocus(page, false)
  await page.keyboard.press('F2')
  await expect(start).toBeFocused()
  await expect(start).toHaveValue('2026-12-02')
  // A press outside closes the picker and drops dates with an error.
  await start.fill('2026-12-40')
  await page.mouse.click(2, 2)
  await expect(start).toHaveCount(0)
  await expect(face(page)).toHaveAccessibleName(/starts Dec 2,/)
  await pane.focus()
  await page.keyboard.press('F2')
  await start.fill('2026-12-03')
  await page.keyboard.press('Enter')
  await expectPaneFocus(page, true)
  await expect(face(page)).toHaveAccessibleName(/starts Dec 3, ends Dec 6/)
  for (let row = 0; row < 3; row++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('F2')
  await expect(page.getByRole('textbox')).toHaveValue('2026-12-14')
  await page.getByRole('button', { name: /December 15, 2026/ }).click()
  await expect(pane).toBeFocused()
  await expect(strip(page)).toContainText('Items moving: 2')
  await page.keyboard.press('Escape')
  await expect(strip(page)).toHaveCount(0)
  await expect(face(page, 3)).toHaveAccessibleName(/milestone Dec 14/)
  await face(page, 6).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(button(page, 'Edit dates')).toHaveCount(0)
}

export async function checkProposals(page: Page) {
  const bar = face(page)
  const original = await bar.elementHandle()
  const before = await move(page)
  await expect(strip(page)).toContainText('Items moving: 3')
  const grid = page.getByRole('grid', { name: 'Work items' })
  const pending = grid.locator('td[aria-busy="true"]')
  await expect(pending).toHaveCount(3)
  const other = grid
    .locator('tr[data-index="4"] td')
    .filter({ hasText: 'Dec 16 → Dec 21' })
  await expect(other).toHaveAttribute('aria-readonly', 'true')
  await expect(other).not.toHaveAttribute('aria-busy', 'true')
  await expect(other.locator('[data-grid-pending]')).toHaveCount(0)
  await expect
    .poll(async () => (await box(original)).x)
    .toBeCloseTo(before.x + before.width / 5)
  await button(page, 'Changes').click()
  const list = page.getByRole('dialog')
  const entry = list.getByRole('button', {
    name: /Refresh the project dashboard/,
  })
  await expect(entry).toContainText('Follows Prepare the release plan')
  await entry.click()
  await expectPaneFocus(page, false)
  await expect(list).toHaveCount(0)
  const pane = page.getByRole('grid', { name: 'Plan Gantt' })
  await expect(pane).toBeFocused()
  const target = face(page, 1)
  await expect(target).toBeInViewport()
  await expect(target).toHaveAccessibleName(/Refresh the project dashboard/)
  await expect
    .poll(() =>
      target.evaluate((node) => {
        const id = node.closest('table')?.getAttribute('aria-activedescendant')
        return (
          id !== undefined &&
          id !== null &&
          document.getElementById(id)?.contains(node)
        )
      }),
    )
    .toBe(true)
  await page.keyboard.press('F2')
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await pressAction(page, 'Cancel')
  await expect(pending).toHaveCount(0)
  await expect(other).not.toHaveAttribute('aria-readonly', 'true')
  await expect.poll(() => box(original)).toEqual(before)
  await original.dispose()
  await button(page, 'Make next apply stale').click()
  await move(page)
  await button(page, 'Apply').click()
  await expect(strip(page)).toContainText('The plan changed.')
  await expectPaneFocus(page, false)
  await button(page, 'Apply').click()
  await expect(bar).toHaveAccessibleName(/starts Dec 3, ends Dec 7/)
  await expect(face(page, 1)).toHaveAccessibleName(/starts Dec 10, ends Dec 14/)
  await button(page, 'Fail next preview').click()
  await move(page)
  await expect(strip(page)).toContainText('Could not check this schedule.')
  await expect(strip(page).getByRole('button')).toHaveCount(1)
  await button(page, 'Cancel').click()
  await expect(strip(page)).toHaveCount(0)
  await expectPaneFocus(page, false)
  await expect(bar).toHaveAccessibleName(/starts Dec 3, ends Dec 7/)
  await other.click()
  await expectActive(grid, other)
  await expect(grid.locator('[data-grid-fill]')).toHaveCount(0)
  await page.keyboard.press('Shift+ArrowLeft')
  await expect(other).toHaveAttribute('aria-selected', 'true')
  await expect(grid.locator('[data-grid-fill]')).toHaveCount(0)
}

export async function checkScrolling(
  page: Page,
  settleScroll: (scroller: Locator) => Promise<void>,
) {
  const viewport = await box(page.getByTestId('timeline-viewport'))
  const scroll = page.getByTestId('timeline-horizontal-strip')
  const bar = face(page)
  await settleScroll(scroll)
  const initial = await scroll.evaluate((node) => node.scrollLeft)
  const { x, width } = await box(bar)
  await hold(page, viewport.x + viewport.width - 1 - (x + width / 2))
  await expect
    .poll(() => scroll.evaluate((node) => node.scrollLeft))
    .toBeGreaterThan(initial + width)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await settleScroll(scroll)
  await expect(strip(page)).toHaveCount(0)
  await button(page, 'Quarter').click()
  await expect.poll(async () => (await box(bar)).width).toBeLessThan(28)
  await settleScroll(scroll)
  await hold(page, 8, 'end')
  await page.mouse.up()
  await pressAction(page, 'Apply')
  await expect(bar).toHaveAccessibleName(/starts Dec 4, ends Dec 8/)
}
