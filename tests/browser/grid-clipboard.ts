import { expect, type Page } from '@playwright/test'
import { expectActive } from './grid-editing'
import { cell, selected } from './grid-ranges'

async function pasteText(page: Page, text: string, type = 'text/plain') {
  await page.evaluate(
    ({ value, format }) => {
      const event = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
      })
      const data = new DataTransfer()
      data.setData(format, value)
      Object.defineProperty(event, 'clipboardData', { value: data })
      document.body.dispatchEvent(event)
    },
    { value: text, format: type },
  )
}

export async function transfer(
  page: Page,
  browser: string,
  type: 'cut' | 'copy',
) {
  if (browser === 'chromium') {
    await page.keyboard.press(type === 'copy' ? 'Control+c' : 'Control+x')
    return async () => page.keyboard.press('Control+v')
  }
  const data = await page.evaluateHandle((action) => {
    const event = new ClipboardEvent(action, {
      bubbles: true,
      cancelable: true,
    })
    const clipboard = new DataTransfer()
    Object.defineProperty(event, 'clipboardData', { value: clipboard })
    const target = document.getSelection()?.anchorNode ?? document.body
    target.dispatchEvent(event)
    return clipboard
  }, type)
  return async () =>
    data.evaluate((clipboard) => {
      const event = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
      })
      Object.defineProperty(event, 'clipboardData', { value: clipboard })
      const target = document.getSelection()?.anchorNode ?? document.body
      target.dispatchEvent(event)
    })
}

async function start(page: Page, row: number, column = 2) {
  const grid = page.getByRole('grid')
  await grid.focus()
  await page.keyboard.press('Control+Home')
  for (let i = -1; i < row; i++) await page.keyboard.press('ArrowDown')
  for (let i = 1; i < column; i++) await page.keyboard.press('ArrowRight')
  return grid
}

export async function checkTransfers(page: Page, browser: string) {
  const grid = await start(page, 3)
  const key = (chord: string) => page.keyboard.press(chord)
  const undo = page.getByRole('button', { name: 'Undo', exact: true })
  await key('Enter')
  const opened = page.getByText('Opened Set default views', { exact: true })
  await expect(grid).toBeFocused()
  await key('Shift+ArrowDown')
  await opened.evaluate((output) =>
    document.getSelection()?.selectAllChildren(output),
  )
  const selectedText = () =>
    page.evaluate(() => document.getSelection()?.toString())
  expect(await selectedText()).toBe('Opened Set default views')
  const paste = await transfer(page, browser, 'copy')
  await key('ArrowDown')
  await key('ArrowDown')
  expect(await selectedText()).toBe('Opened Set default views')
  await paste()
  await expect(cell(grid, 5, 2)).toContainText('Set default views')
  await expect(cell(grid, 6, 2)).toContainText('Refine search results')
  await expect(selected(grid)).toHaveCount(2)
  await expect(cell(grid, 6, 2)).toHaveAttribute('aria-selected', 'true')
  await key('Control+z')
  await expect(cell(grid, 5, 2)).toContainText('Review team permissions')
  await expect(cell(grid, 6, 2)).toContainText('Simplify invitations')
  await key('Control+Shift+z')
  await expect(cell(grid, 6, 2)).toContainText('Refine search results')
  await key('Escape')
  const restore = await transfer(page, browser, 'cut')
  await expect(cell(grid, 5, 2)).not.toContainText('Set default views')
  await restore()
  await expect(cell(grid, 5, 2)).toContainText('Set default views')
  await key('Delete')
  await expect(cell(grid, 5, 2)).not.toContainText('Set default views')
  await undo.click()
  await expect(cell(grid, 5, 2)).toContainText('Set default views')
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(cell(grid, 5, 2)).not.toContainText('Set default views')

  // Two people share this name. Only a paste with the member id can match it.
  await start(page, 0, 6)
  const pasteOwner = await transfer(page, browser, 'copy')
  await key('ArrowDown')
  await key('ArrowDown')
  await expect(cell(grid, 2, 6)).toContainText('Release agent')
  await pasteOwner()
  await expect(cell(grid, 2, 6)).toContainText('Maya Patel')
}

export async function checkResolving(page: Page) {
  await page.getByRole('button', { name: 'Hold searches' }).click()
  const grid = await start(page, 0, 6)
  const owner = cell(grid, 0, 6)
  const cancel = page.getByRole('button', { name: 'Cancel', exact: true })
  await pasteText(page, 'Leo Park')
  await expect(page.getByText('Looking up people…')).toBeVisible()
  await cancel.click()
  await expect(page.getByText('Search canceled')).toBeVisible()
  await page.getByRole('button', { name: 'Release all searches' }).click()
  await expect(owner).toContainText('Maya Patel')
  await grid.focus()
  await pasteText(page, 'Leo Park\r\nLeo Park\r\nMaya Patel')
  await expect(owner).toContainText('Leo Park')
  await expect(page.getByText('Skipped 2 cells')).toBeVisible()
  await expect(cell(grid, 2, 6)).not.toContainText('Maya Patel')
  await expect(selected(grid)).toHaveCount(3)
  await page.keyboard.press('Control+z')
  await expect(owner).toContainText('Maya Patel')
  await page.keyboard.press('Control+y')
  await expect(owner).toContainText('Leo Park')
}

export async function checkPasteCancellation(page: Page) {
  await page.getByRole('button', { name: 'Hold searches' }).click()
  const grid = await start(page, 0, 6)
  const owner = cell(grid, 0, 6)
  const cancel = page.getByRole('button', { name: 'Cancel', exact: true })
  await pasteText(page, 'Leo Park')
  await expect(cancel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(cancel).toBeHidden()
  await expect(page.getByText('Search canceled')).toBeVisible()
  await pasteText(page, 'Leo Park')
  await expect(cancel).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await pasteText(page, 'Sprint')
  await expect(cell(grid, 0, 3)).toContainText('Sprint')
  await expect(cancel).toBeHidden()
  await page.getByRole('button', { name: 'Release all searches' }).click()
  await expect(owner).toContainText('Maya Patel')
  await page.getByRole('button', { name: 'Fail searches' }).click()
  await grid.focus()
  await pasteText(page, 'Phase\tDone\tWeb\tLeo Park')
  await expect(cell(grid, 0, 3)).toContainText('Phase')
  await expect(owner).toContainText('Maya Patel')
  await expect(page.getByText('Skipped 1 cell', { exact: true })).toBeVisible()
}

export async function checkClipboardInput(page: Page) {
  const grid = await start(page, 0)
  const title = cell(grid, 0, 2)
  const notice = page.getByText('Could not read the clipboard.')
  await pasteText(page, '{', 'application/x-aster-cells+json')
  await expect(notice).toBeVisible()
  await expect(title).toContainText('Prepare the release plan')
  await pasteText(page, '"Foo" is broken\t"abc')
  await expect(title).toContainText('"Foo" is broken')
  await expect(cell(grid, 0, 3)).toContainText('"abc')
  await expect(notice).toBeHidden()
  await pasteText(page, 'image', 'image/png')
  await expect(notice).toBeVisible()
  await expect(title).toContainText('"Foo" is broken')
}

export async function checkLatePaste(page: Page) {
  await page.getByRole('button', { name: 'Hold searches' }).click()
  const grid = await start(page, 0, 3)
  const milestone = cell(grid, 0, 3)
  await pasteText(page, 'Sprint')
  await expect(milestone).toContainText('Sprint')
  await pasteText(page, 'Phase\tDone\tWeb\tLeo Park\tMaya Patel')
  await expect(
    page.getByRole('button', { name: 'Cancel', exact: true }),
  ).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Shift+ArrowDown')
  await page
    .getByRole('button', { name: 'Undo', exact: true })
    .dispatchEvent('click')
  await expect(milestone).toContainText('Public beta')
  await page
    .getByRole('button', { name: 'Release all searches' })
    .dispatchEvent('click')
  await expect(cell(grid, 0, 6)).toContainText('Leo Park')
  // Only the reviewer directory has a single match for this name.
  await expect(cell(grid, 0, 7)).toHaveAccessibleName(
    'Participants: Maya Patel',
  )
  await expect(page.getByText('Skipped 1 cell', { exact: true })).toBeVisible()
  await expect(milestone).toContainText('Public beta')
  await expectActive(grid, cell(grid, 0, 2))
  await expect(selected(grid)).toHaveCount(2)
  await expect(cell(grid, 1, 2)).toHaveAttribute('aria-selected', 'true')
}

async function drag(page: Page) {
  const grid = page.getByRole('grid')
  await grid.locator('[data-grid-fill]').hover()
  await page.mouse.down()
  await cell(grid, 7, 2).hover()
  await expect(cell(grid, 7, 2)).toHaveAttribute('data-grid-filling', '')
}

export async function checkSingleFill(page: Page) {
  const grid = await start(page, 1)
  const handle = grid.locator('[data-grid-fill]')
  await expect(handle).toHaveCount(0)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  await expect(handle).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  const status = cell(grid, 2, 4)
  await expect(status.locator('[data-grid-fill]')).toBeVisible()
  expect(await handle.boundingBox()).toMatchObject({ width: 14, height: 14 })
  await status.locator('[data-grid-edit-affordance]').click()
  await expect(page.getByRole('combobox')).toBeFocused()
  await expect(handle).toHaveCount(0)
  await page.keyboard.press('Escape')
  await start(page, 3)
  await drag(page)
  await page.mouse.up()
  for (let row = 4; row <= 7; row++)
    await expect(cell(grid, row, 2)).toContainText('Set default views')
  await expect(selected(grid)).toHaveCount(5)
}

export async function checkFilling(page: Page) {
  const grid = await start(page, 3)
  await page.keyboard.press('Shift+ArrowDown')
  await drag(page)
  await expect(cell(grid, 5, 2)).toContainText('Review team permissions')
  await page.mouse.up()
  await expect(cell(grid, 5, 2)).toContainText('Set default views')
  await expect(cell(grid, 6, 2)).toContainText('Refine search results')
  await expect(cell(grid, 7, 2)).toContainText('Set default views')
  await page.keyboard.press('Control+z')
  await expect(cell(grid, 5, 2)).toContainText('Review team permissions')
  await start(page, 0)
  await page.keyboard.press('Shift+ArrowRight')
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Control+d')
  await expect(page.getByText('Skipped 3 cells')).toBeVisible()
  await expect(cell(grid, 1, 2)).toContainText('Refresh the project dashboard')
  await expect(cell(grid, 2, 2)).toContainText('Prepare the release plan')
  await pasteText(page, 'Cycle')
  await expect(cell(grid, 0, 3)).toContainText('Cycle')
  await expect(cell(grid, 1, 3)).toContainText('Public beta')
  await expect(cell(grid, 2, 3)).toContainText('Public beta')
  await expect(cell(grid, 3, 3)).toContainText('Cycle')
}

export async function prepareClipboard(
  page: Page,
  state: 'handle' | 'fill' | 'resolving' | 'skipped',
  locale: 'en' | 'zh-CN',
) {
  const en = locale === 'en'
  await expect(page.getByRole('grid')).toBeVisible()
  if (state === 'resolving') {
    await page
      .getByRole('button', { name: en ? 'Hold searches' : '暂停搜索' })
      .click()
    await start(page, 0, 6)
    await pasteText(page, en ? 'Leo Park' : '林予安')
    await expect(
      page.getByRole('button', { name: en ? 'Cancel' : '取消', exact: true }),
    ).toBeVisible()
    return
  }
  const grid = await start(page, state === 'skipped' ? 0 : 3)
  await page.keyboard.press('Shift+ArrowDown')
  if (state !== 'fill') await page.keyboard.press('Shift+ArrowRight')
  if (state === 'skipped') {
    await page.keyboard.press('Shift+ArrowDown')
    await pasteText(page, en ? 'Launch' : '正式发布')
    await expect(
      page.getByText(en ? 'Skipped 3 cells' : '已跳过 3 个单元格'),
    ).toBeVisible()
  }
  await expect(grid.locator('[data-grid-fill]')).toBeVisible()
  if (state === 'fill') await drag(page)
}
