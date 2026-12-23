import { expect, type Locator, type Page } from '@playwright/test'
import { expectActive } from './grid-editing'
import { cell, selected } from './grid-ranges'

function box(grid: Locator, index: number) {
  return cell(grid, index, 1).getByRole('checkbox')
}

function button(scope: Page | Locator, name: string) {
  return scope.getByRole('button', { name, exact: true })
}

function bar(page: Page) {
  return page.getByRole('toolbar', { name: 'Bulk actions' })
}

function barHeight(page: Page) {
  return bar(page).evaluate((node) => node.getBoundingClientRect().height)
}

async function checkTail(
  grid: Locator,
  scroller: Locator,
  index: number,
  height: number,
) {
  await scroller.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  const last = box(grid, index)
  await expect(last).toBeVisible()
  await expect
    .poll(() =>
      last.evaluate((checkbox) => {
        const row = checkbox.closest('tr')
        const axis = checkbox.closest('[data-aster-scroll]')
        if (!row || !axis) throw Error('Missing selection row or scroller')
        if (axis.scrollTop + axis.clientHeight < axis.scrollHeight - 1)
          axis.scrollTop = axis.scrollHeight
        const bottom =
          axis.getBoundingClientRect().top + axis.clientTop + axis.clientHeight
        return bottom - row.getBoundingClientRect().bottom
      }),
    )
    .toBeCloseTo(height + 32, 2)
}

async function settleFonts(grid: Locator) {
  await grid.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve()
        })
      })
    })
  })
}

async function settleGroup(grid: Locator) {
  // The group above the first item is taller than the unloaded row.
  await expect
    .poll(() =>
      grid.evaluate((table) => {
        const group = table.querySelector('tbody tr[data-index="0"]')
        const item = table.querySelector('tbody tr[data-index="1"]')
        return (
          !!group?.querySelector('button') &&
          !!item?.querySelector('[role="checkbox"]') &&
          group.getBoundingClientRect().bottom ===
            item.getBoundingClientRect().top
        )
      }),
    )
    .toBe(true)
}

async function narrow(page: Page, grid: Locator) {
  const inset = await grid.evaluate(
    (table) => innerWidth - table.getBoundingClientRect().width,
  )
  await page.setViewportSize({ width: 480 + inset, height: 800 })
  await expect(grid).toHaveCSS('width', '480px')
}

const shift = { modifiers: ['Shift' as const] }

async function expectPainted(target: Locator, painted: boolean) {
  await expect(target).toBeVisible()
  await expect
    .poll(() =>
      target.evaluate((node) => {
        let opacity = 1
        for (let el: Element | null = node; el; el = el.parentElement)
          opacity *= Number(getComputedStyle(el).opacity)
        return opacity
      }),
    )
    .toBe(painted ? 1 : 0)
}

async function expectSlot(grid: Locator, index: number, showBox: boolean) {
  const slot = cell(grid, index, 1)
  const number = (index + 1).toLocaleString('en')
  await expectPainted(box(grid, index), showBox)
  await expectPainted(slot.getByText(number, { exact: true }), !showBox)
  await expect(slot).toHaveAccessibleName(new RegExp('\\b' + number + '\\b'))
}

async function watchSlot(grid: Locator, index: number, grouped = false) {
  await settleFonts(grid)
  const slot = cell(grid, index, 1)
  const nodes = await slot.evaluateHandle((node, expectGroup) => {
    const table = node.closest('table')
    const header = table?.querySelector('thead [aria-colindex="1"]')
    const box = node.querySelector('[role="checkbox"]')
    const title = node.nextElementSibling
    if (!header || !title || !box) throw Error('Missing leading column')
    const group = table?.querySelector('td[aria-colspan] button')
    if (!group && expectGroup) throw Error('Missing group toggle')
    return [header, node, box, title, ...(group ? [group] : [])]
  }, grouped)
  const positions = () =>
    nodes.evaluate((elements) =>
      elements.map((element) => {
        if (!element.isConnected) throw Error('Replaced grid cell')
        const { x, y, width, height } = element.getBoundingClientRect()
        return { x, y, width, height }
      }),
    )
  const before = await positions()
  expect(before[0]?.width).toBe(before[1]?.width)
  expect(before[0]?.x).toBe(before[1]?.x)
  expect(
    await box(grid, index).evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return element.contains(
        document.elementFromPoint(x + width / 2, y + height / 2),
      )
    }),
  ).toBe(true)
  return async () => {
    expect(await positions()).toEqual(before)
  }
}

export async function checkSlot(page: Page) {
  const grid = page.getByRole('grid')
  const header = grid.getByRole('checkbox', { name: 'Select all rows' })
  await header.hover()
  await expectPainted(header, true)
  await expectSlot(grid, 1, false)
  await settleGroup(grid)
  const stable = await watchSlot(grid, 1, true)
  await cell(grid, 1, 2).hover()
  await expectSlot(grid, 1, true)
  await expectSlot(grid, 2, false)
  await stable()
  await header.hover()
  await expectSlot(grid, 1, false)
  await cell(grid, 1, 1).click()
  await expect(box(grid, 1)).toBeChecked()
  await cell(grid, 4, 1).click(shift)
  await expect(bar(page)).toContainText('4 selected')
  await header.hover()
  await expectActive(grid, cell(grid, 1, 1))
  for (const index of [1, 2, 3, 4]) await expect(box(grid, index)).toBeChecked()
  await expectSlot(grid, 2, true)
  await stable()
  await grid.press('ArrowDown')
  await grid.press('Space')
  await expect(box(grid, 2)).not.toBeChecked()
  await expectActive(grid, cell(grid, 2, 1))
  await expectSlot(grid, 2, true)
  await button(page, 'Hide every fourth row').focus()
  await expectSlot(grid, 2, false)
  await expectSlot(grid, 1, true)
  await stable()
}

export async function checkTreeSlot(page: Page) {
  const grid = page.getByRole('treegrid')
  await expect(grid).toBeVisible()
  await expectSlot(grid, 2, false)
  const stable = await watchSlot(grid, 2)
  await cell(grid, 2, 2).hover()
  await expectSlot(grid, 2, true)
  await stable()
  await cell(grid, 2, 1).click()
  await expect(box(grid, 2)).toBeChecked()
  await grid.getByRole('columnheader').first().hover()
  await expectSlot(grid, 2, true)
  await stable()
}

export async function checkWideSlot(page: Page) {
  const grid = page.getByRole('grid')
  await box(grid, 2).click()
  await page.mouse.move(0, 0)
  await grid.press('Control+End')
  const last = cell(grid, 1242, 1)
  await expect(last).toBeInViewport()
  await expectSlot(grid, 1242, false)
  const stable = await watchSlot(grid, 1242)
  const number = last.getByText('1,243', { exact: true })
  expect(await number.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
  await last.hover()
  await expectSlot(grid, 1242, true)
  await stable()
  await last.click(shift)
  await page.mouse.move(0, 0)
  await expectPainted(last.getByRole('status'), true)
  await expectPainted(box(grid, 1242), false)
  await expectPainted(number, false)
  await stable()
}

export async function prepareBulk(
  page: Page,
  state: 'some' | 'all' | 'narrow' | 'busy',
  locale: string,
) {
  const zh = locale === 'zh-CN'
  const grid = page.getByRole('grid')
  const toolbar = page.getByRole('toolbar')
  await expect(grid).toBeVisible()
  if (state === 'narrow') await narrow(page, grid)
  if (state === 'some') {
    await box(grid, 1).click()
    await box(grid, 13).click(shift)
    await grid.press('Control+Home')
    await button(page, zh ? '每四项隐藏一项' : 'Hide every fourth row').click()
    await expect(toolbar).toContainText(
      zh ? '已选择 12 项，其中 3 项已隐藏' : '12 selected, 3 hidden',
    )
    await expect(box(grid, 1)).toBeChecked()
  } else {
    await grid.getByRole('columnheader').first().getByRole('checkbox').click()
    await expect(toolbar).toContainText(
      zh ? '已选择全部 1,240 项' : 'All 1,240 selected',
    )
    if (state === 'busy') {
      await button(toolbar, zh ? '导出' : 'Export').click()
      await expect(toolbar).toContainText(zh ? '正在导出…' : 'Exporting…')
    } else if (state === 'narrow') {
      await button(toolbar, zh ? '更多操作' : 'More actions').click()
      await expect(
        page.getByRole('menuitem', { name: zh ? '删除' : 'Delete' }),
      ).toBeVisible()
    }
  }
  await page.mouse.move(0, 0)
}

export async function checkHeader(page: Page) {
  const grid = page.getByRole('grid')
  const header = grid.getByRole('checkbox', { name: 'Select all rows' })
  await settleGroup(grid)
  const first = await box(grid, 1).evaluateHandle((node) => node)
  const position = () =>
    first.evaluate((node) =>
      node.isConnected ? node.getBoundingClientRect().top : null,
    )
  const before = await position()
  expect(before).not.toBeNull()
  await header.click()
  await expect(header).toBeChecked()
  await expect(bar(page)).toContainText('All 1,240 selected')
  const height = await barHeight(page)
  expect(await position()).toBe(before)
  await box(grid, 1).click()
  await expect(header).toHaveAttribute('aria-checked', 'mixed')
  await box(grid, 3).click()
  await box(grid, 7).click(shift)
  await button(bar(page), 'Assign').click()
  await expect(
    page.getByText('Assign · Except: 0, 2, 3, 4, 5', { exact: true }),
  ).toBeVisible()
  await header.click()
  await expect(box(grid, 3)).toBeChecked()
  await header.click()
  await expect(bar(page)).toBeHidden()
  expect(await position()).toBe(before)
  await grid.press('Control+Home')
  await expectActive(grid, grid.getByRole('columnheader').first())
  await page.keyboard.press('Space')
  await expect(header).toBeChecked()
  await page.keyboard.press('Enter')
  await expect(header).not.toBeChecked()
  await page.keyboard.press('Control+a')
  await expect(header).toBeChecked()
  await button(page, 'Hide every fourth row').click()
  await expect(bar(page)).toBeHidden()
  await expect(box(grid, 1)).not.toBeChecked()
  await settleGroup(grid)
  await checkTail(grid, grid, 932, height)
}

export async function checkRowRange(page: Page) {
  const grid = page.getByRole('grid')
  await box(grid, 1).click()
  await expectActive(grid, cell(grid, 1, 1))
  const anchor = cell(grid, 4, 2)
  await anchor.click()
  await page.keyboard.press('Shift+ArrowDown')
  await expect(selected(grid)).toHaveCount(2)
  await box(grid, 4).click(shift)
  await expectActive(grid, anchor)
  await expect(selected(grid)).toHaveCount(2)
  await page.keyboard.press('Space')
  await expect(box(grid, 6)).toBeChecked()
  await expect(bar(page)).toContainText('5 selected')
  await page.keyboard.press('Space')
  await expect(box(grid, 4)).not.toBeChecked()
  await expect(box(grid, 6)).not.toBeChecked()
  await page.keyboard.press('Shift+Space')
  await page.keyboard.press('Shift+Space')
  await button(bar(page), 'Assign').click()
  await expect(
    page.getByText('Assign · IDs: 0, 1, 2, 3, 4', { exact: true }),
  ).toBeVisible()
  await expect(button(page, 'Release IDs')).toBeDisabled()
}

async function requestRows(page: Page) {
  const grid = page.getByRole('grid')
  await box(grid, 2).click()
  await grid.press('Control+End')
  await box(grid, 1242).click(shift)
  await expect(cell(grid, 1242, 1).getByRole('status')).toBeVisible()
  await expect(bar(page)).toContainText('1 selected')
}

export async function checkUnloaded(page: Page) {
  await requestRows(page)
  const grid = page.getByRole('grid')
  await checkTail(grid, grid, 1242, await barHeight(page))
  await button(page, 'Release IDs').click()
  await expect(bar(page)).toContainText('1,239 selected')
  await button(bar(page), 'Assign').click()
  const ids = Array.from({ length: 1239 }, (_, i) => String(i + 1))
  await expect(
    page.getByRole('status').filter({ hasText: 'Assign · IDs:' }),
  ).toHaveText('Assign · IDs: ' + ids.join(', '))
}

export async function checkLateRows(page: Page) {
  await requestRows(page)
  await page.keyboard.press('Escape')
  const grid = page.getByRole('grid')
  await expect(cell(grid, 1242, 1).getByRole('status')).toBeHidden()
  await box(grid, 1241).click()
  await button(page, 'Release IDs').click()
  await expect(button(page, 'Release IDs')).toBeDisabled()
  await button(bar(page), 'Assign').click()
  await expect(
    page.getByText('Assign · IDs: 1, 1238', { exact: true }),
  ).toBeVisible()
  await expect(box(grid, 1242)).not.toBeChecked()
}

export async function checkNewResult(page: Page) {
  await requestRows(page)
  await button(page, 'Hide every fourth row').click()
  await button(page, 'Release IDs').click()
  const grid = page.getByRole('grid')
  await grid.press('Control+Home')
  await box(grid, 3).click(shift)
  await button(bar(page), 'Assign').click()
  await expect(
    page.getByText('Assign · IDs: 1, 2', { exact: true }),
  ).toBeVisible()
}

export async function checkBulkKeys(page: Page) {
  const grid = page.getByRole('grid')
  const toolbar = bar(page)
  await box(grid, 1).click()
  await grid.press('Tab')
  await expect(button(toolbar, 'Assign')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(button(toolbar, 'Export')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(button(toolbar, 'Move')).toBeFocused()
  await expect(page.getByRole('tooltip')).toHaveText(
    'You cannot move these items',
  )
  await page.keyboard.press('End')
  await expect(button(toolbar, 'Clear selection')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(button(toolbar, 'Assign')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(grid).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await expect(toolbar).toBeHidden()
  await expect(grid).toBeFocused()
  await expect(box(grid, 1)).not.toBeChecked()
}

export async function checkBulkMenu(page: Page) {
  const grid = page.getByRole('grid')
  const toolbar = bar(page)
  await box(grid, 1).click()
  await button(toolbar, 'Mark done').focus()
  await narrow(page, grid)
  await expect(button(toolbar, 'More actions')).toBeFocused()
  await page.keyboard.press('Enter')
  const menu = page.getByRole('menu')
  const move = menu.getByRole('menuitem', { name: 'Move' })
  await expect(move).toBeDisabled()
  await move.hover()
  await expect(page.getByRole('tooltip')).toHaveText(
    'You cannot move these items',
  )
  await menu.getByRole('menuitem', { name: 'Delete' }).click()
  await expect(page.getByText('Delete · IDs: 0', { exact: true })).toBeVisible()
  await expect(toolbar).toBeHidden()
  await expect(grid).toBeFocused()
}

export async function checkBusy(page: Page) {
  const grid = page.getByRole('grid')
  await box(grid, 1).click()
  const toolbar = bar(page)
  await button(toolbar, 'Export').click()
  await expect(toolbar).toContainText('Exporting…')
  await box(grid, 2).click()
  await expect(box(grid, 2)).toBeChecked()
  await grid.press('Tab')
  await page.keyboard.press('End')
  await expect(button(toolbar, 'Clear selection')).toBeFocused()
  await expect(button(toolbar, 'Clear selection')).toBeDisabled()
  await page.keyboard.press('Enter')
  await expect(button(toolbar, 'Assign')).toBeDisabled()
  await button(page, 'Finish export').click()
  await expect(toolbar).toContainText('2 selected')
  await expect(page.getByText('Export · IDs: 0', { exact: true })).toBeVisible()
}

export async function checkTimelineBulk(page: Page) {
  const grid = page.getByRole('grid', { name: 'Work items' })
  await expect(grid).toBeVisible()
  await box(grid, 0).click()
  await box(grid, 1).click()
  const toolbar = bar(page)
  await expect(toolbar).toContainText('2 selected')
  await expect(button(toolbar, 'More actions')).toHaveCount(0)
  const height = await barHeight(page)
  const frame = page.getByTestId('timeline-scroll')
  const center = (locator: Locator) =>
    locator.evaluate((node) => {
      const rect = node.getBoundingClientRect()
      return rect.left + rect.width / 2
    })
  expect(
    Math.abs((await center(frame)) - (await center(toolbar))),
  ).toBeLessThan(1)
  await grid.press('Tab')
  await expect(button(toolbar, 'Assign')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.getByText('Assign · IDs: row-0, row-1', { exact: true }),
  ).toBeVisible()
  await button(toolbar, 'Clear selection').click()
  await expect(grid).toBeFocused()
  await expect(toolbar).toBeHidden()
  await expect(box(grid, 0)).not.toBeChecked()
  await expect(box(grid, 1)).not.toBeChecked()
  await checkTail(grid, frame, 9999, height)
}
