import { expect, type Locator, type Page } from '@playwright/test'
import { expectActive } from './grid-editing'

export function cell(grid: Locator, row: number, column: number) {
  return grid.locator(
    'tbody tr[data-index="' +
      String(row) +
      '"] [aria-colindex="' +
      String(column) +
      '"]',
  )
}

export function selected(grid: Locator) {
  return grid.locator('tbody [aria-colindex][aria-selected="true"]')
}

export async function prepareRange(
  page: Page,
  grid: Locator,
  state: 'range' | 'selected-rows',
) {
  if (state === 'selected-rows') {
    for (const index of [3, 6]) {
      const checkbox = cell(grid, index, 1).getByRole('checkbox')
      await checkbox.click()
      await expect(checkbox).toBeChecked()
    }
  }
  await expect(grid.locator('tbody tr[data-index="8"]')).toHaveAttribute(
    'aria-busy',
    'false',
  )
  await expect(grid.locator('tbody tr[data-index="2"]')).toHaveAttribute(
    'aria-busy',
    'false',
  )
  const anchor = cell(grid, 8, 5)
  await anchor.click()
  await cell(grid, 2, 2).click({ modifiers: ['Shift'] })
  await expectActive(grid, anchor)
  await expect(selected(grid)).toHaveCount(24)
  await page.mouse.move(0, 0)
}

async function checkEdges(page: Page, grid: Locator) {
  const edges = await grid.evaluate((table) => {
    const header = table.querySelector('thead')
    const title = table.querySelector('tbody th')
    if (!header || !title) throw Error('Missing grid cells')
    const box = table.getBoundingClientRect()
    return {
      top: header.getBoundingClientRect().bottom,
      left: title.getBoundingClientRect().right,
      bottom: box.top + table.clientHeight,
      right: box.left + table.clientWidth,
    }
  })
  await page.mouse.move(edges.right - 2, edges.bottom - 2)
  await expect
    .poll(
      () =>
        selected(grid).evaluateAll((cells) =>
          cells.some(
            (item) =>
              Number(item.closest('tr')?.getAttribute('data-index')) >= 12 &&
              Number(item.getAttribute('aria-colindex')) >= 10,
          ),
        ),
      { intervals: [50] },
    )
    .toBe(true)
  expect(
    await grid.evaluate((table) => table.scrollLeft > 0 && table.scrollTop > 0),
  ).toBe(true)
  await page.mouse.move(edges.left + 1, edges.top + 1)
  await expect
    .poll(() => grid.evaluate((table) => [table.scrollLeft, table.scrollTop]), {
      intervals: [50],
    })
    .toEqual([0, 0])
}

export async function checkRanges(page: Page) {
  const grid = page.getByRole('grid')
  const anchor = cell(grid, 4, 2)
  const link = anchor.getByRole('button', { name: 'Set default views' })
  const opened = page.getByText('Opened Set default views', { exact: true })
  const hint = page.getByRole('tooltip')
  const status = page.getByRole('status')
  await link.hover()
  await page.mouse.down()
  try {
    await expect(opened).toHaveCount(0)
    await expect(hint).toHaveText('Set default views')
    await cell(grid, 7, 4).hover()
    await expect(selected(grid)).toHaveCount(9)
    await expect(hint).toHaveCount(0)
    await expect(cell(grid, 5, 1)).not.toHaveAttribute('aria-selected', 'true')
    await expect(cell(grid, 7, 4)).toHaveAttribute('aria-selected', 'true')
    await checkEdges(page, grid)
    await link.hover()
  } finally {
    await page.mouse.up()
  }
  await expect(opened).toHaveCount(0)
  await expectActive(grid, anchor)
  expect(await page.evaluate(() => document.getSelection()?.toString())).toBe(
    '',
  )
  await cell(grid, 6, 3).click({ modifiers: ['Shift'] })
  await expectActive(grid, anchor)
  await expect(selected(grid)).toHaveCount(4)
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+ArrowUp')
  await expect(selected(grid)).toHaveCount(3)
  await page.keyboard.press('Shift+ArrowDown')
  await cell(grid, 2, 2).getByRole('button').hover()
  await expect(status).toHaveText('Selection: 2 × 3')
  await expect(hint).toHaveCount(0)
  await page.keyboard.press('Shift+Space')
  await expect(cell(grid, 4, 1).getByRole('checkbox')).toBeChecked()
  await expect(selected(grid)).toHaveCount(6)
  await page.keyboard.press('Escape')
  await expect(selected(grid)).toHaveCount(0)
  await expect(status).toBeEmpty()
  await expectActive(grid, anchor)
  await link.hover()
  await expect(hint).toHaveText('Set default views')
}

function readFormats(data: DataTransfer) {
  return {
    text: data.getData('text/plain'),
    html: data.getData('text/html'),
    json: data.getData('application/x-aster-cells+json'),
  }
}

async function copy(page: Page, browser: string) {
  if (browser !== 'chromium') {
    const transfer = await page.evaluateHandle(() => {
      const event = new ClipboardEvent('copy', {
        bubbles: true,
        cancelable: true,
      })
      const data = new DataTransfer()
      Object.defineProperty(event, 'clipboardData', { value: data })
      const target = document.getSelection()?.anchorNode ?? document.body
      target.dispatchEvent(event)
      return data
    })
    return transfer.evaluate(readFormats)
  }
  await page.keyboard.press('Control+c')
  const paste = await page.evaluateHandle(() => {
    const data = new DataTransfer()
    document.addEventListener(
      'paste',
      (event) => {
        event.preventDefault()
        const source = event.clipboardData
        if (!source) throw Error('Missing paste data')
        for (const type of source.types)
          data.setData(type, source.getData(type))
      },
      { once: true },
    )
    return data
  })
  await page.keyboard.press('Control+v')
  return paste.evaluate(readFormats)
}

export async function checkCopy(page: Page, browser: string) {
  const grid = page.getByRole('grid')
  const anchor = cell(grid, 4, 2)
  await anchor.getByRole('button', { name: 'Set default views' }).click()
  await expectActive(grid, anchor)
  const single = await copy(page, browser)
  expect(single.text).toBe('Set default views')
  await expect(page.getByText('Copied 1 cell', { exact: true })).toBeAttached()

  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  const opened = page.getByText('Opened Set default views', { exact: true })
  await opened.evaluate((element) => {
    const selection = document.getSelection()
    selection?.selectAllChildren(element)
  })
  await expectActive(grid, anchor)
  expect(await page.evaluate(() => document.getSelection()?.toString())).toBe(
    'Opened Set default views',
  )
  const range = await copy(page, browser)
  const rows = [
    ['Set default views', 'In progress'],
    ['Refine search results', 'In review'],
  ]
  expect(range.text.replaceAll('\r\n', '\n')).toBe(
    rows.map((row) => row.join('\t')).join('\n'),
  )
  expect(range.html).toContain('<td>Set default views</td><td>In progress</td>')
  expect(range.html).toContain(
    '<td>Refine search results</td><td>In review</td>',
  )
  expect(JSON.parse(range.json)).toEqual({
    version: 1,
    columns: ['text', 'text'],
    rows: rows.map((row) => row.map((text) => ({ text }))),
  })
  await expect(page.getByText('Copied 4 cells', { exact: true })).toBeAttached()
  await expect(selected(grid)).toHaveCount(4)
}
