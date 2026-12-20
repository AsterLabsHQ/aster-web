import { expect, type Locator, type Page } from '@playwright/test'
import { expectActive } from './grid-editing'
import { checkOcclusion } from './grid-pickers'

type Reach = (page: Page, target: Locator) => Promise<void>

function dates(page: Page) {
  const grid = page.getByRole('grid', { name: 'Work items' })
  const first = grid.locator('tbody tr[data-index="0"]')
  const schedule = first.locator('[aria-colindex="3"]')
  const review = first.locator('[aria-colindex="4"]')
  const dialog = page.getByRole('dialog')
  const start = dialog.getByRole('textbox', { name: 'Start' })
  const end = dialog.getByRole('textbox', { name: 'End' })
  const clear = dialog.getByRole('button', { name: 'Clear', exact: true })
  return { grid, schedule, review, dialog, start, end, clear }
}

export async function prepareDateRange(
  page: Page,
  state: 'range' | 'open' | 'invalid' | 'preview',
  locale: 'en' | 'zh-CN',
  reach: Reach,
) {
  const zh = locale === 'zh-CN'
  const grid = page.getByRole('grid')
  if (state === 'range') {
    await grid.locator('tbody tr[data-index="0"] [aria-colindex="3"]').click()
    await page.mouse.move(0, 0)
    await page.keyboard.press('F2')
  } else {
    await page
      .getByRole('button', { name: zh ? '选择日期' : 'Choose dates' })
      .click()
  }
  const dialog = page.getByRole('dialog')
  const inputs = dialog.getByRole('textbox')
  await expect(inputs.first()).toBeFocused()
  await expect(inputs.first()).toHaveValue('2026-12-11')
  await expect(inputs.last()).toHaveValue('2026-12-22')
  await expect(dialog.getByRole('gridcell', { selected: true })).toHaveCount(2)
  if (state === 'range')
    return page.getByRole('grid', { name: zh ? '工作项' : 'Work items' })
  if (state === 'open') {
    await inputs.last().fill('')
    await expect(dialog.getByRole('gridcell', { selected: true })).toHaveCount(
      1,
    )
  } else if (state === 'invalid') {
    await inputs.first().fill('2026-12-25')
    await expect(inputs.first()).toHaveAccessibleDescription(
      zh ? '结束日期早于开始日期' : 'End precedes start',
    )
  } else {
    await page.keyboard.press('Alt+ArrowDown')
    await expect(dialog.locator('td button:focus')).toHaveText('11')
    const day = dialog.getByRole('button', {
      name: zh ? /12月15日/ : /December 15, 2026/,
    })
    await reach(page, day)
    await expect(day).toBeVisible()
  }
  return dialog
}

export async function checkDateRange(
  page: Page,
  reach: Reach,
  settle: (grid: Locator) => Promise<void>,
) {
  const { grid, schedule, review, dialog, start, end, clear } = dates(page)
  const key = (value: string) => page.keyboard.press(value)
  const day = (number: number) =>
    dialog.getByRole('button', {
      name: new RegExp('December ' + String(number) + ', 2026'),
    })
  const click = async (target: Locator) => {
    await settle(grid)
    await reach(page, target)
    await target.click()
  }
  const open = async () => {
    await key('Enter')
    await expect(start).toBeFocused()
  }
  const month = dialog.getByRole('grid')
  const previous = dialog.getByRole('button', { name: 'Previous month' })
  const next = dialog.getByRole('button', { name: 'Next month' })
  await expect(schedule).toContainText('2026-12-11')
  await grid.focus()
  for (const move of ['Control+Home', 'ArrowDown', 'ArrowRight', 'ArrowRight'])
    await key(move)
  await expectActive(grid, schedule)
  await key('1')
  await expectActive(grid, schedule)
  await open()
  await expect(dialog).toHaveAccessibleName('Schedule')
  await expect(schedule).toHaveCSS('outline-width', '2px')
  await expect(start).toHaveValue('2026-12-11')
  await expect
    .poll(() =>
      start.evaluate(
        (node) =>
          node instanceof HTMLInputElement &&
          node.selectionStart === 0 &&
          node.selectionEnd === node.value.length,
      ),
    )
    .toBe(true)
  await expect(month).toHaveAccessibleName('December 2026')
  await expect(month.getByRole('columnheader').first()).toHaveAccessibleName(
    'Sunday',
  )
  await expect(month.getByRole('gridcell')).toHaveCount(42)
  await expect(month.locator('button[tabindex="0"]')).toHaveCount(1)
  await expect(day(18)).toHaveAccessibleName(/In range.*Today/)
  await expect(day(12)).toHaveAccessibleName(/Non-working day/)
  await expect
    .poll(() => dialog.evaluate((node) => node.getAnimations().length))
    .toBe(0)
  const popup = await dialog.elementHandle()
  const size = () =>
    popup.evaluate((node) => {
      const calendar = node.querySelector('[role="grid"]')
      if (!node.isConnected || !calendar) throw Error('Disconnected calendar')
      const { width, height, top } = node.getBoundingClientRect()
      return {
        width,
        height,
        monthOffset: calendar.getBoundingClientRect().top - top,
      }
    })
  const initial = await size()
  await key('Tab')
  await expect(end).toBeFocused()
  await key('Tab')
  await expect(previous).toBeFocused()
  await key('Tab')
  await expect(next).toBeFocused()
  await key('Enter')
  await expect(month).toHaveAccessibleName('January 2027')
  await expect.poll(size).toEqual(initial)
  await key('Shift+Tab')
  await key('Enter')
  await expect(month).toHaveAccessibleName('December 2026')
  await key('Shift+Tab')
  await key('Shift+Tab')
  await expect(start).toBeFocused()
  await start.fill('2026-02-29')
  await expect(start).toHaveAccessibleDescription('Enter a valid date')
  await expect.poll(size).toEqual(initial)
  await key('Enter')
  await expect(start).toBeFocused()
  await start.fill('2026-12-23')
  await expect(start).toHaveAccessibleDescription('End precedes start')
  await expect.poll(size).toEqual(initial)
  await popup.dispose()
  await key('Shift+Tab')
  await expect(start).toBeFocused()
  await start.fill('2026-12-13')
  await start.dispatchEvent('focusout', { relatedTarget: null })
  await expect(start).toBeFocused()
  await expect(start).toHaveValue('2026-12-13')
  await start.fill('2026-12-')
  await checkOcclusion(page, grid, schedule, start, '2026-12-', settle)
  await key('Escape')
  await expectActive(grid, schedule)
  await expect(schedule).toContainText('2026-12-11')
  await open()
  await key('Alt+ArrowDown')
  await expect(day(11)).toBeFocused()
  await key('ArrowRight')
  await key('Enter')
  await expect(start).toHaveValue('2026-12-12')
  await key('ArrowDown')
  await expect(day(19)).toBeFocused()
  await key('Enter')
  await expectActive(grid, schedule)
  await expect(schedule).toContainText(/2026-12-12.*2026-12-19/)
  await open()
  await end.fill('')
  await key('Tab')
  await expect(previous).toBeFocused()
  await key('Tab')
  await key('Tab')
  await expect(
    month.getByRole('button').and(page.locator(':focus')),
  ).toHaveCount(1)
  await key('Tab')
  await expect(clear).toBeFocused()
  await key('Tab')
  await expectActive(grid, review)
  await expect(schedule).toContainText(/2026-12-12.*None/)
  await open()
  await expect(clear).toHaveCount(0)
  await start.fill('')
  await expect(start).toHaveAccessibleDescription('Both dates are required')
  await start.fill('2026-12-15')
  await key('Shift+Tab')
  await expectActive(grid, schedule)
  await expect(review).toContainText('2026-12-15')
  await click(schedule.locator('[data-grid-edit-affordance]'))
  await expect(start).toBeFocused()
  await click(day(13))
  await expect(start).toHaveValue('2026-12-13')
  await click(day(22))
  await expect(end).toHaveValue('2026-12-22')
  await click(review)
  await expectActive(grid, review)
  await expect(schedule).toContainText(/2026-12-13.*2026-12-22/)
  await click(schedule.locator('[data-grid-edit-affordance]'))
  await expect(start).toBeFocused()
  await click(clear)
  await expect(clear).toBeDisabled()
  await expect(start).toHaveValue('')
  await expect(end).toHaveValue('')
  await click(page.getByRole('button', { name: 'Show full schedule' }))
  await expect(dialog).toHaveCount(0)
  await expect(grid).not.toBeFocused()
  await expect(schedule).toContainText('None')
  const middle = grid.locator('tbody tr[data-index="6"] [aria-colindex="3"]')
  await click(middle.locator('[data-grid-edit-affordance]'))
  await expect(start).toBeFocused()
  await expect
    .poll(() =>
      dialog.evaluate((node) => {
        const table = document.querySelector('table[aria-label="Work items"]')
        const header = table?.querySelector('thead')
        if (!table || !header) throw Error('Missing table boundary')
        const box = node.getBoundingClientRect()
        return (
          box.top >= header.getBoundingClientRect().bottom &&
          box.bottom <= table.getBoundingClientRect().bottom
        )
      }),
    )
    .toBe(true)
  await key('Escape')
  await expectActive(grid, middle)
}
