import { expect, type Locator, type Page } from '@playwright/test'
import { expectActive } from './grid-editing'
import { settled } from './settled'

function firstCell(grid: Locator, column: number) {
  return grid.locator(
    'tbody tr[data-index="0"] [aria-colindex="' + String(column) + '"]',
  )
}

export async function preparePickerState(
  page: Page,
  grid: Locator,
  locale: 'zh-CN' | 'en',
  state: 'filter' | 'chips' | 'searching' | 'failed' | 'invalid',
) {
  const zh = locale === 'zh-CN'
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  if (state === 'searching')
    await button(zh ? '暂停搜索' : 'Hold searches').click()
  if (state === 'failed')
    await button(zh ? '模拟搜索失败' : 'Fail searches').click()
  const column = { filter: 3, chips: 4, searching: 6, failed: 5, invalid: 4 }[
    state
  ]
  await firstCell(grid, column).click()
  await page.mouse.move(0, 0)
  await page.keyboard.press('F2')
  const input = page.getByRole('combobox')
  await expect(input).toBeFocused()
  await settled(input)
  if (state === 'filter') {
    await input.fill(zh ? '中' : 'in')
    await expect(page.getByRole('option')).toHaveCount(2)
  } else if (state === 'chips') {
    await expect(button(zh ? '移除 网页端' : 'Remove Web')).toBeVisible()
    await expect(button(zh ? '移除 平台' : 'Remove Platform')).toBeVisible()
  } else if (state === 'searching') {
    const agent = page.getByRole('option', {
      name: zh ? '发布助手' : 'Release agent',
    })
    await expect(agent).toBeVisible()
    await input.fill(zh ? '周' : 'Maya')
    await expect(
      page.getByRole('status', { name: zh ? '正在搜索…' : 'Searching…' }),
    ).toBeVisible()
    await expect(agent).toBeVisible()
  } else if (state === 'failed') {
    await expect(
      page.getByText(zh ? '无法搜索成员' : 'Could not search for people', {
        exact: true,
      }),
    ).toBeVisible()
  } else {
    await page.keyboard.press('Delete')
    await expect(input).toHaveAccessibleDescription(
      zh ? '请至少选择一个标签' : 'Choose at least one label',
    )
  }
}

async function composition(page: Page, editor: Locator) {
  const session = await page.context().newCDPSession(page)
  try {
    await session.send('Input.imeSetComposition', {
      text: 'rev',
      selectionStart: 3,
      selectionEnd: 3,
    })
    await expect(editor).toHaveValue('rev')
    for (const key of ['ArrowDown', 'Enter', 'Escape', 'Tab', 'ArrowUp']) {
      await page.keyboard.press(key)
      await expect(editor).toBeFocused()
      await expect(editor).toHaveValue('rev')
    }
    await session.send('Input.insertText', { text: 'review' })
    await expect(editor).toHaveValue('review')
    await page.keyboard.press('Enter')
  } finally {
    await session.detach()
  }
}

export async function checkOcclusion(
  page: Page,
  grid: Locator,
  cell: Locator,
  editor: Locator,
  expected: string,
  settle: (grid: Locator) => Promise<void>,
) {
  const handle = await editor.elementHandle()
  const painted = () =>
    handle.evaluate((element) => {
      if (
        !element.isConnected ||
        element.ownerDocument.activeElement !== element
      )
        throw Error('Lost picker focus')
      for (
        let node: Element | null = element;
        node;
        node = node.parentElement
      ) {
        if (getComputedStyle(node).opacity === '0') return false
      }
      return true
    })
  await expect.poll(painted).toBe(true)
  for (const direction of ['header', 'pinned', 'outside']) {
    await settle(grid)
    await cell.evaluate((element, axis) => {
      const table = element.closest('table')
      if (!table) throw Error('Missing grid')
      const box = element.getBoundingClientRect()
      if (axis === 'header') table.scrollTop += box.height
      else if (axis === 'pinned') table.scrollLeft += element.clientWidth
      else table.scrollTop = table.scrollHeight
    }, direction)
    await settle(grid)
    await expect
      .poll(painted, { message: 'Hide picker behind ' + direction })
      .toBe(false)
    await page.keyboard.press('ArrowLeft')
    await expect
      .poll(painted, { message: 'Reveal picker from ' + direction })
      .toBe(true)
    await expect(editor).toHaveValue(expected)
    await expect
      .poll(() =>
        cell.evaluate((element) => {
          const table = element.closest('table')
          const header = table?.querySelector('thead')?.getBoundingClientRect()
          const pinned = element.parentElement
            ?.querySelector('th')
            ?.getBoundingClientRect()
          const box = element.getBoundingClientRect()
          return (
            !!header &&
            !!pinned &&
            box.top >= header.bottom &&
            box.left >= pinned.right
          )
        }),
      )
      .toBe(true)
  }
  await handle.dispose()
}

type Reach = (page: Page, target: Locator) => Promise<void>
type Settle = (grid: Locator) => Promise<void>

function controls(page: Page, grid: Locator, reach: Reach, settle: Settle) {
  const key = (value: string) => page.keyboard.press(value)
  const click = async (target: Locator) => {
    await settle(grid)
    await reach(page, target)
    await target.click()
  }
  const option = (name: string) =>
    page.getByRole('option', { name, exact: true })
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  const editor = page.getByRole('combobox')
  const open = async (target: string | Locator) => {
    if (typeof target === 'string') await key(target)
    else await click(target)
    await expect(editor).toBeFocused()
  }
  return { key, click, option, button, editor, open }
}

export async function checkOptionPickers(
  page: Page,
  grid: Locator,
  browserName: string,
  reach: Reach,
  settle: Settle,
) {
  const { key, click, option, button, editor, open } = controls(
    page,
    grid,
    reach,
    settle,
  )
  const status = firstCell(grid, 3)
  const labels = firstCell(grid, 4)
  const owner = firstCell(grid, 5)
  await expect(status).toContainText('In progress')
  await grid.focus()
  for (const move of ['Control+Home', 'ArrowDown', 'ArrowRight', 'ArrowRight'])
    await key(move)
  await expectActive(grid, status)
  await open('d')
  await expect(status).toHaveCSS('outline-width', '2px')
  await expect(editor).toHaveValue('d')
  await key('o')
  await expect(option('Done')).toBeVisible()
  await editor.dispatchEvent('focusout', { relatedTarget: null })
  await expect(editor).toBeFocused()
  await expect(editor).toHaveValue('do')
  await expect(option('Done')).toHaveAttribute('data-highlighted')
  await checkOcclusion(page, grid, status, editor, 'do', settle)
  await key('Enter')
  await expectActive(grid, status)
  await expect(status).toContainText('Done')

  if (browserName === 'chromium') {
    await open('F2')
    await composition(page, editor)
    await expectActive(grid, status)
    await expect(status).toContainText('In review')
  }

  await open('p')
  await key('Enter')
  await expectActive(grid, status)
  await expect(status).toContainText('In progress')
  await open('Enter')
  await expect(option('Blocked')).toBeDisabled()
  await editor.fill('missing')
  await expect(page.getByText('No matches', { exact: true })).toBeVisible()
  await key('Enter')
  await expect(editor).toBeFocused()
  await key('Tab')
  await expectActive(grid, labels)
  await open('Enter')
  await key('Delete')
  await expect(editor).toHaveAccessibleDescription('Choose at least one label')
  await key('Tab')
  await expect(editor).toBeFocused()
  await expect(editor).toHaveAccessibleDescription('Choose at least one label')
  await click(button('Hold searches'))
  await expect(editor).not.toBeFocused()
  await expect(editor).toHaveAccessibleDescription('Choose at least one label')
  await click(button('Release all searches'))
  await click(status)
  await expect(editor).toBeFocused()
  await key('Escape')
  await expectActive(grid, labels)
  await expect(page.getByRole('status')).toContainText(
    'Edits to Labels were discarded',
  )
  await expect(labels).toContainText('Web')
  await open('Enter')
  await key('Backspace')
  await expect(button('Remove Platform')).toHaveCount(0)
  await key('Shift+Tab')
  await expectActive(grid, status)
  await expect(labels).not.toContainText('Platform')

  await open(labels.locator('[data-grid-edit-affordance]'))
  await click(option('Platform'))
  await expect(button('Remove Platform')).toBeVisible()
  await expect(labels).not.toContainText('Platform')
  await click(owner)
  await expectActive(grid, owner)
  await expect(labels).toContainText('Platform')
}

export async function checkPersonPickers(
  page: Page,
  grid: Locator,
  reach: Reach,
  settle: Settle,
) {
  const { key, click, option, button, editor, open } = controls(
    page,
    grid,
    reach,
    settle,
  )
  const owner = firstCell(grid, 5)
  const reviewers = firstCell(grid, 6)
  await click(owner)
  await expectActive(grid, owner)
  await open(owner)
  await expect(owner).toHaveCSS('outline-width', '2px')
  await click(option('Release agent'))
  await expectActive(grid, owner)
  await expect(owner).toContainText('Release agent')
  await open(reviewers.locator('[data-grid-edit-affordance]'))
  await click(button('Remove Maya Patel'))
  await editor.dispatchEvent('focusout', { relatedTarget: null })
  await expect(editor).toBeFocused()
  await expect(button('Remove Maya Patel')).toHaveCount(0)
  await key('Escape')
  await expectActive(grid, reviewers)
  await open(reviewers)
  await expect(button('Remove Maya Patel')).toHaveCount(0)
  await click(option('Maya Patel'))
  await click(button('Hold searches'))
  await expect(editor).toHaveCount(0)
  await expect(grid).not.toBeFocused()
  await open(reviewers.locator('[data-grid-edit-affordance]'))
  await expect(button('Remove Maya Patel')).toBeVisible()
  await key('Escape')
  await expectActive(grid, reviewers)
  await key('ArrowLeft')
  await expectActive(grid, owner)
  await open('Enter')
  await expect(option('Release agent')).toBeVisible()
  await settled(option('Leo Park'))
  const before = await option('Leo Park').boundingBox()
  await editor.fill('Maya')
  await expect(page.getByRole('status', { name: 'Searching…' })).toBeVisible()
  await key('Enter')
  await expect(editor).toBeFocused()
  expect(await option('Leo Park').boundingBox()).toEqual(before)
  await editor.fill('Leo')
  await expect(page.getByText('Search canceled', { exact: true })).toBeVisible()
  const release = button('Release latest search')
  await release.dispatchEvent('click')
  await expect(page.getByRole('option')).toHaveCount(1)
  await expect(option('Leo Park')).toBeVisible()
  await release.dispatchEvent('click')
  await expect(release).toBeDisabled()
  await settle(grid)
  await expect(option('Leo Park')).toBeVisible()
  await expect(option('Maya Patel')).toHaveCount(0)
  await click(option('Leo Park'))
  await expectActive(grid, owner)
  await expect(owner).toContainText('Leo Park')
  await click(button('Release all searches'))
  await click(button('Hold searches'))
  await open(owner.locator('[data-grid-edit-affordance]'))
  await editor.fill('Maya')
  await expect(release).toBeEnabled()
  await key('Escape')
  await expectActive(grid, owner)
  await expect(page.getByText('Search canceled', { exact: true })).toBeVisible()
  await click(button('Release all searches'))
  await expect(editor).toHaveCount(0)
  await click(button('Fail searches'))
  await open(owner.locator('[data-grid-edit-affordance]'))
  await expect(
    page.getByText('Could not search for people', { exact: true }),
  ).toBeVisible()
  await expect(editor).toBeFocused()
  await key('Escape')
  await expectActive(grid, owner)
  await expect(owner).toContainText('Leo Park')
}
