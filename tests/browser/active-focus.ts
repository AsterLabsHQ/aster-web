import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'
import { expectActive } from './grid-editing'
import { cell } from './grid-ranges'

async function inside(popup: Locator) {
  await expect(popup).toBeVisible()
  await expect
    .poll(() => popup.evaluate((node) => node.contains(document.activeElement)))
    .toBe(true)
}

function watchOutline(cell: Locator) {
  return cell.evaluateHandle((node) => {
    let gap = false
    function check() {
      if (!node.isConnected || getComputedStyle(node).outlineWidth !== '2px')
        gap = true
      frame = requestAnimationFrame(check)
    }
    let frame = requestAnimationFrame(check)
    return () => {
      cancelAnimationFrame(frame)
      return gap
    }
  })
}

async function header(page: Page, book: string) {
  await openForm(page, book, 'grid--work-items')
  const grid = page.getByRole('grid')
  const first = cell(grid, 0, 1)
  await expect(first).toBeVisible()
  await expect(first).toHaveCSS('outline-style', 'none')
  await page.keyboard.press('Tab')
  await expectActive(grid, first)
  await expect(first).toHaveCSS('outline-width', '2px')
  await grid.press('ArrowUp')
  await grid.press('ArrowRight')
  const title = grid.getByRole('columnheader', { name: 'Title' })
  await expectActive(grid, title)
  await expect(title).toHaveCSS('outline-width', '2px')
  const watch = await watchOutline(title)
  await grid.press('Enter')
  await inside(page.getByRole('menu'))
  await expect(title).toHaveCSS('outline-width', '2px')
  await page.keyboard.press('Escape')
  await expectActive(grid, title)
  await grid.press('F2')
  await expect(title.getByRole('separator')).toBeFocused()
  await expect(title).toHaveCSS('outline-width', '2px')
  await page.keyboard.press('Enter')
  await expectActive(grid, title)
  expect(await watch.evaluate((stop) => stop())).toBe(false)
  await grid.press('Tab')
  await expect(
    page.getByRole('button', { name: 'Compact', exact: true }),
  ).toBeFocused()
  await expect(title).toHaveCSS('outline-style', 'none')
}

async function toolbar(page: Page, book: string) {
  await openForm(page, book, 'viewtoolbar--with-grid')
  const grid = page.getByRole('grid')
  const title = grid.getByRole('rowheader').first()
  await expect(title).toBeVisible()
  await title.click()
  await expectActive(grid, title)
  await expect(title).toHaveCSS('outline-width', '2px')
  const sort = page.getByRole('button', { name: 'Sort', exact: true })
  await sort.click()
  const search = page.getByRole('combobox', { name: 'Search fields' })
  await expect(search).toBeFocused()
  await search.fill('Stat')
  await expect(title).toHaveCSS('outline-style', 'none')
  await page.keyboard.press('Escape')
  await expect(sort).toBeFocused()
  await expect(title).toHaveCSS('outline-style', 'none')
  await grid.focus()
  await expectActive(grid, title)
  await expect(title).toHaveCSS('outline-width', '2px')
}

async function fill(page: Page, book: string) {
  await openForm(page, book, 'grid--clipboard')
  const grid = page.getByRole('grid')
  const status = cell(grid, 2, 4)
  await expect(status).toBeVisible()
  await status.click()
  await page.mouse.move(0, 0)
  await expectActive(grid, status)
  const handle = status.locator('[data-grid-fill]')
  const glyph = status.locator('[data-grid-edit-affordance]')
  await expect(handle).toBeVisible()
  await expect(glyph).toHaveCSS('opacity', '1')
  const position = await status.elementHandle()
  const geometry = () =>
    position.evaluate((node) => {
      const { x, y, width, height } = node.getBoundingClientRect()
      return node.isConnected && [x, y, width, height]
    })
  const before = await geometry()
  await grid.press('Tab')
  await expect(grid).not.toBeFocused()
  await expect(status).toHaveCSS('outline-style', 'none')
  await expect(handle).toBeHidden()
  await expect(glyph).toHaveCSS('opacity', '0')
  expect(await geometry()).toEqual(before)
  await page.keyboard.press('Shift+Tab')
  await expectActive(grid, status)
  await expect(status).toHaveCSS('outline-width', '2px')
  await expect(handle).toBeVisible()
  await expect(glyph).toHaveCSS('opacity', '1')
  expect(await geometry()).toEqual(before)

  await grid.press('Shift+ArrowDown')
  const end = cell(grid, 3, 4)
  const corner = end.locator('[data-grid-fill]')
  await expect(corner).toBeVisible()
  const color = await end.evaluate(
    (node) => getComputedStyle(node).backgroundColor,
  )
  await grid.press('Tab')
  await expect(corner).toBeHidden()
  await expect(end).toHaveCSS('background-color', color)
  await page.keyboard.press('Shift+Tab')
  await expectActive(grid, status)
  await expect(corner).toBeVisible()
}

async function panes(page: Page, book: string) {
  await openForm(page, book, 'timeline--plan-gantt')
  const grid = page.getByRole('grid', { name: 'Work items' })
  const pane = page.getByRole('grid', { name: 'Plan Gantt' })
  const first = cell(grid, 0, 1)
  const bar = pane.locator('[data-timeline-bar]').first()
  const face = bar.locator('[data-timeline-bar-face]')
  const lane = page.locator('[data-timeline-surface="0"]')
  await expect(face).toBeVisible()
  const idle = await lane.evaluate(
    (node) => getComputedStyle(node).backgroundColor,
  )
  await expect(first).toHaveCSS('outline-style', 'none')
  await expect(face).toHaveCSS('outline-style', 'none')
  const separator = page.locator('[data-split-separator]')
  await separator.press('Shift+Tab')
  await expectActive(grid, first)
  await expect(first).toHaveCSS('outline-width', '2px')
  await expect(face).toHaveCSS('outline-style', 'none')
  await grid.press('Tab')
  await expect(separator).toBeFocused()
  await expect(first).toHaveCSS('outline-style', 'none')
  await page.keyboard.press('Tab')
  await expectActive(pane, bar)
  await expect(face).toHaveCSS('outline-width', '2px')
  await expect(lane).not.toHaveCSS('background-color', idle)
  await expect(first).toHaveCSS('outline-style', 'none')
  await page.getByRole('tab', { name: 'Table + Timeline' }).click()
  await expect(face).toHaveCSS('outline-style', 'none')
  await expect(lane).toHaveCSS('background-color', idle)
  await separator.press('Tab')
  await expectActive(pane, bar)
  await expect(face).toHaveCSS('outline-width', '2px')
}

async function chooser(page: Page, book: string) {
  await openForm(page, book, 'timeline--scales')
  const pane = page.locator('[data-timeline-pane]')
  const face = pane.locator('[data-timeline-bar-face]').first()
  await expect(face).toBeVisible()
  await pane.focus()
  await expect(face).toHaveCSS('outline-width', '2px')
  const watch = await watchOutline(face)
  await pane
    .getByRole('button', { name: '2 overlapping items' })
    .first()
    .click()
  const popup = page.getByRole('dialog')
  await inside(popup)
  await popup
    .getByRole('button', { name: /Refresh the project dashboard/ })
    .focus()
  await expect(face).toHaveCSS('outline-width', '2px')
  await page.keyboard.press('Escape')
  await expect(pane).toBeFocused()
  await expect(face).toHaveCSS('outline-width', '2px')
  expect(await watch.evaluate((stop) => stop())).toBe(false)
}

export const activeFocus = {
  'grid header': header,
  'grid toolbar': toolbar,
  'grid fill': fill,
  'timeline panes': panes,
  'timeline chooser': chooser,
}
