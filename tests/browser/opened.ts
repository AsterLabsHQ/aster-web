import { expect, type Page } from '@playwright/test'
import { openForm } from './form-parts'
import { expectActive } from './grid-editing'

export async function openList(
  page: Page,
  storybook: string,
  view: 'grid' | 'timeline',
) {
  await openForm(page, storybook, view + '--opened')
  const grid = page.getByRole('grid', { name: 'Work items' })
  const current = grid.locator('tr[aria-current="true"]')
  await expect(current).toBeVisible()
  const next = page.getByRole('button', { name: 'Next', exact: true })
  const vertical = view === 'grid' ? grid : page.getByTestId('timeline-scroll')
  const row = (index: number) =>
    grid.locator('tr[data-index="' + String(index) + '"]')
  return { grid, next, current, vertical, row }
}

export async function followList(
  page: Page,
  storybook: string,
  view: 'grid' | 'timeline',
) {
  const { grid, next, current, vertical, row } = await openList(
    page,
    storybook,
    view,
  )
  await grid.focus()
  await grid.press('ArrowRight')
  await next.focus()
  await vertical.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect(row(9999)).toBeInViewport()
  await next.press('Enter')
  await expect(current).toHaveAttribute('data-index', '1')
  await expect(row(1)).toBeInViewport({
    ratio: view === 'timeline' ? 0.1 : 0.5,
  })
  await expect(next).toBeFocused()
  if (view === 'timeline')
    await expect(
      page.locator('[data-timeline-row][aria-current=true]'),
    ).toHaveAttribute('data-index', '1')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(current).toHaveCount(0)
  await expectActive(grid, row(1).getByRole('rowheader'))
  await grid.press('ArrowDown')
  await expectActive(grid, row(2).getByRole('rowheader'))
}

export async function chartFocus(page: Page, storybook: string) {
  const { next, grid } = await openList(page, storybook, 'timeline')
  await page.getByRole('tab', { name: 'Timeline', exact: true }).click()
  await expect(grid).toBeHidden()
  const pane = page.getByRole('grid', { name: 'Plan Gantt' })
  await expect(pane).toBeVisible()
  await next.press('Enter')
  await expect(next).toBeFocused()
  const marked = pane.locator('tr[aria-current="true"]')
  await expect(marked).toHaveAttribute('data-index', '1')
  const face = pane.locator(
    'tr[data-index="1"] [data-timeline-bar-face][data-active]',
  )
  await expect(face).toHaveCSS('outline-style', 'none')
  const line = page.locator('[data-timeline-opened]')
  await expect(line).toBeInViewport()
  await expect
    .poll(async () => (await line.boundingBox())?.y)
    .toBe((await marked.boundingBox())?.y)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(pane).toBeFocused()
  await expect(face).toHaveCSS('outline-width', '2px')
  await page.keyboard.press('ArrowDown')
  await expect
    .poll(() =>
      pane.evaluate((el) => {
        const id = el.getAttribute('aria-activedescendant')
        const cell = id === null ? null : document.getElementById(id)
        if (!cell || !el.contains(cell)) return
        const box = cell.getBoundingClientRect()
        const viewport = el.getBoundingClientRect()
        if (
          box.right <= viewport.left ||
          box.left >= viewport.right ||
          box.top >= innerHeight ||
          box.bottom <= 0
        )
          return
        return cell.closest('tr')?.getAttribute('data-index')
      }),
    )
    .toBe('2')
}

export async function editWhileOpen(page: Page, storybook: string) {
  const { grid, next, current, row } = await openList(page, storybook, 'grid')
  await grid.focus()
  await grid.press('ArrowRight')
  await grid.press('F2')
  const editor = page.getByRole('textbox')
  await expect(editor).toBeFocused()
  await editor.fill('Draft')
  // Simulate external updates without blurring the editor.
  await next.dispatchEvent('click')
  await next.dispatchEvent('click')
  await expect(current).toHaveAttribute('data-index', '2')
  await expect(editor).toBeFocused()
  await expect(editor).toHaveValue('Draft')
  await editor.press('Escape')
  await expectActive(grid, row(2).getByRole('rowheader'))
}

export async function reorderOpen(page: Page, storybook: string) {
  const { grid, next, current, row } = await openList(page, storybook, 'grid')
  await next.click()
  await grid.evaluate((el) => {
    el.scrollTop = el.scrollHeight / 2
  })
  await expect(row(5000)).toBeInViewport()
  const original = await grid.elementHandle()

  const position = () =>
    original.evaluate((el) => [el.isConnected, el.scrollTop, el.scrollLeft])
  const before = await position()
  // A result update from outside the table must not focus its header.
  await grid
    .getByRole('button', { name: 'Title', exact: true })
    .dispatchEvent('click')
  await expect(row(5000)).not.toHaveAttribute('aria-busy', 'true')
  await expect(row(5000)).toContainText('6000')
  expect(await position()).toEqual(before)
  await grid.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect(current).toHaveAttribute('data-index', '9998')
  await expect(current).toContainText('Refresh the project dashboard')
}

export async function keepReading(
  page: Page,
  storybook: string,
  view: 'grid' | 'timeline',
) {
  const { grid, vertical, row } = await openList(page, storybook, view)
  await grid.focus()
  await grid.press('ArrowRight')
  await grid.press('ArrowDown')
  const original = await vertical.elementHandle()
  await original.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect(row(9999)).toBeInViewport()
  const position = () =>
    original.evaluate((el) => [el.isConnected, el.scrollTop, el.scrollLeft])
  const before = await position()
  await page.keyboard.press('Enter')
  await expect(row(1)).toHaveAttribute('aria-current', 'true')
  await expect(grid).toBeFocused()
  expect(await position()).toEqual(before)
}
