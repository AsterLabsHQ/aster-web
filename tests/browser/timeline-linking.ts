import { expect, type Page, type Locator } from '@playwright/test'
import { aligned } from './timeline-dependencies'

function cell(page: Page, row: number) {
  return page.locator(
    '[data-timeline-row][data-index="' + String(row) + '"] [data-timeline-bar]',
  )
}
function face(page: Page, row: number) {
  return cell(page, row).locator('[data-timeline-bar-face]')
}
function line(page: Page, id: string) {
  return page.locator('path[data-dependency="' + id + '"]')
}
function pane(page: Page) {
  return page.getByRole('grid', { name: 'Plan Gantt' })
}
function strip(page: Page) {
  return page.getByRole('region', { name: 'Schedule changes' })
}
function button(parent: Page | Locator, name: string) {
  return parent.getByRole('button', { name, exact: true })
}
async function box(node: Locator) {
  const rect = await node.boundingBox()
  if (!rect) throw Error('Missing link target')
  return rect
}

export async function linkingStory(
  page: Page,
  storybook: string,
  theme: string,
  density: string,
  locale: string,
) {
  await page.setViewportSize({ width: 1440, height: 840 })
  await page.goto(
    storybook +
      '/iframe.html?viewMode=story&embed=true&id=ui-timeline--linking&args=theme:' +
      theme +
      ';density:' +
      density +
      ';locale:' +
      locale,
  )
  await expect(face(page, 0)).toBeVisible()
}

async function hoverHandle(page: Page) {
  const source = face(page, 0)
  await source.hover()
  const handle = cell(page, 0).locator('[data-link-handle]')
  await handle.hover()
  const rect = await box(handle)
  const bar = await box(source)
  expect(rect.x).toBeGreaterThanOrEqual(bar.x + bar.width)
  expect(rect.y + rect.height / 2).toBeCloseTo(bar.y + bar.height / 2)
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

async function point(page: Page, row: number, finish: boolean) {
  const { x, y, width, height } = await box(face(page, row))
  await page.mouse.move(x + width * (finish ? 0.75 : 0.25), y + height / 2, {
    steps: 3,
  })
}

async function drag(page: Page, finish: boolean, english = true) {
  await hoverHandle(page)
  await page.mouse.down()
  await point(page, 5, finish)
  const label = page.locator('[data-link-label]')
  await expect(label).toContainText(
    english ? 'Review team permissions' : '审核团队权限',
  )
  await expect(label).toContainText(
    finish ? 'Finish to finish' : english ? 'Finish to start' : '完成后开始',
  )
  if (!english) {
    await expect
      .poll(() =>
        label.evaluate((node) => {
          const style = getComputedStyle(node)
          const contentHeight =
            node.clientHeight -
            parseFloat(style.paddingTop) -
            parseFloat(style.paddingBottom)
          return Math.round(contentHeight / parseFloat(style.lineHeight))
        }),
      )
      .toBe(1)
  }
  await expect(page.locator('[data-link-draft]')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

async function drop(page: Page) {
  await page.mouse.up()
  await page.mouse.move(0, 0)
  await expect(page.locator('[data-link-draft]')).toHaveCount(0)
  await expect(line(page, 'link-0-5')).toHaveAttribute('data-link-proposed', '')
}

async function openPicker(page: Page, successor: boolean, english = true) {
  await face(page, 0).click()
  const card = page.getByRole('dialog', {
    name: english ? 'Prepare the release plan' : '制定发布计划',
  })
  const add = card.getByRole('button', {
    name: english ? 'Add' : '添加',
    exact: true,
  })
  await add.nth(successor ? 1 : 0).click()
  const picker = page.getByRole('dialog', {
    name: successor ? (english ? 'Successors' : '后续项') : 'Predecessors',
  })
  await expect(picker).toBeVisible()
  return picker
}

export async function prepareLinking(
  page: Page,
  state: 'handle' | 'drag' | 'add' | 'review',
  locale: string,
) {
  const english = locale === 'en'
  if (state === 'handle') {
    await hoverHandle(page)
    return
  }
  if (state === 'add') {
    const picker = await openPicker(page, true, english)
    await page.mouse.move(0, 0)
    await expect(
      picker.getByRole('option', {
        name: english ? /Refresh the project dashboard/ : /更新项目概览/,
      }),
    ).toBeDisabled()
    return
  }
  await drag(page, false, english)
  if (state === 'review') {
    await drop(page)
    await expect(
      page.getByRole('region', {
        name: english ? 'Schedule changes' : '排期变更',
      }),
    ).toBeVisible()
  }
}

export async function checkLinkDrag(page: Page) {
  await drag(page, false)
  await aligned(page, 0, 5, 'fs', true)
  await drop(page)
  await button(strip(page), 'Cancel').click()
  await expect(line(page, 'link-0-5')).toHaveCount(0)
  await drag(page, true)
  await aligned(page, 0, 5, 'ff', true)
  await drop(page)
  await button(strip(page), 'Apply').click()
  await expect(line(page, 'link-0-5')).toBeVisible()
  await expect(line(page, 'link-0-5')).not.toHaveAttribute(
    'data-link-proposed',
    '',
  )
  await expect(pane(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('dialog').getByRole('button', {
      name: /Review team permissions Finish to finish/,
    }),
  ).toBeVisible()
}

export async function checkLinkScroll(
  page: Page,
  settle: (target: Locator) => Promise<void>,
) {
  const scroller = page.getByTestId('timeline-scroll')
  await hoverHandle(page)
  await settle(scroller)
  const before = await scroller.evaluate((node) => node.scrollTop)
  const { y, height } = await box(scroller)
  const { x, width } = await box(face(page, 0))
  await page.mouse.down()
  await page.mouse.move(x + width / 2, y + height - 1)
  // Half a view moves the source out of sight. A frame scrolls a limited distance, so more would test the paint speed.
  await expect
    .poll(() => scroller.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(before + height / 2)
  await expect(page.locator('[data-link-draft]')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await settle(scroller)
  await expect(page.locator('[data-link-draft]')).toHaveCount(0)
  await expect(strip(page)).toHaveCount(0)
}

export async function checkLinkPicker(page: Page) {
  await pane(page).press('Enter')
  await button(page.getByRole('dialog'), 'Add').nth(1).press('Enter')
  const picker = page.getByRole('dialog', { name: 'Successors' })
  const input = picker.getByRole('combobox', { name: 'Find a work item' })
  const options = picker.getByRole('option')
  const disabled = options.filter({ hasText: 'Refresh the project dashboard' })
  async function highlighted(option: Locator) {
    await expect(input).toBeFocused()
    await expect
      .poll(() =>
        option.evaluate((node) => {
          const doc = node.ownerDocument
          const id = doc.activeElement?.getAttribute('aria-activedescendant')
          return (
            id !== undefined && id !== null && doc.getElementById(id) === node
          )
        }),
      )
      .toBe(true)
    await expect(option).toBeInViewport()
  }
  await expect(input).toBeFocused()
  await expect(face(page, 0)).toHaveCSS('outline-width', '2px')
  await page.keyboard.type('rex')
  await expect(options).toHaveCount(0)
  await page.keyboard.press('Backspace')
  await expect(options).toHaveCount(3)
  await expect(disabled).toBeDisabled()
  await expect(disabled).toHaveAccessibleName(
    'Task Refresh the project dashboard',
  )
  await expect(disabled).toHaveAccessibleDescription('Already linked')
  await highlighted(disabled)
  await page.keyboard.press('Enter')
  await highlighted(disabled)
  await page.keyboard.press('ArrowDown')
  await highlighted(options.filter({ hasText: 'Refine search results' }))
  await page.keyboard.press('ArrowDown')
  const permissions = options.filter({ hasText: 'Review team permissions' })
  await highlighted(permissions)
  await page.keyboard.press('Tab')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(
    picker.getByRole('tab', { name: 'Finish to finish', selected: true }),
  ).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(input).toHaveValue('re')
  await expect(options).toHaveCount(3)
  await highlighted(permissions)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(pane(page)).toBeFocused()
  await expect(line(page, 'link-0-5')).toHaveAttribute('data-link-proposed', '')
  await button(strip(page), 'Apply').press('Enter')
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('dialog').getByRole('button', {
      name: /Review team permissions Finish to finish/,
    }),
  ).toBeVisible()
}

export async function checkLinkMenu(page: Page) {
  const card = page.getByRole('dialog', { name: 'Prepare the release plan' })
  const dashboard = card
    .getByRole('listitem')
    .filter({ hasText: 'Refresh the project dashboard' })
  await face(page, 0).click()
  await expect(card.getByRole('list', { name: 'Predecessors' })).toContainText(
    'Confirm release budget',
  )
  await expect(
    button(
      card.getByRole('list', { name: 'Predecessors' }),
      'Dependency actions',
    ),
  ).toHaveCount(0)
  const actions = button(dashboard, 'Dependency actions')
  const start = page.getByRole('menuitemradio', { name: 'Finish to start' })
  const finish = page.getByRole('menuitemradio', { name: 'Finish to finish' })
  await actions.click()
  await expect(start).toBeChecked()
  await expect(face(page, 0)).toHaveCSS('outline-width', '2px')
  await expect(finish).not.toBeChecked()
  await start.click()
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(card).toBeVisible()
  await expect(strip(page)).toHaveCount(0)
  await actions.click()
  await finish.click()
  await expect(line(page, 'link-0-1')).toHaveAttribute('data-link-proposed', '')
  await button(strip(page), 'Apply').click()
  await page.keyboard.press('Enter')
  await expect(dashboard).toContainText('Finish to finish')
  await actions.click()
  await expect(finish).toBeChecked()
  await expect(start).not.toBeChecked()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await expect(line(page, 'link-0-1')).toHaveCount(0)
  await expect(strip(page)).toHaveCount(0)
  await expect(pane(page)).toBeFocused()
  await page.keyboard.press('Control+z')
  await expect(line(page, 'link-0-1')).toBeVisible()
  await page.keyboard.press('Control+Shift+z')
  await expect(line(page, 'link-0-1')).toHaveCount(0)
}

export async function checkLinkRefusal(page: Page) {
  await hoverHandle(page)
  await page.mouse.down()
  await point(page, 1, false)
  await expect(page.locator('[data-link-draft]')).toBeVisible()
  await page.mouse.up()
  await expect(page.locator('[data-link-draft]')).toHaveCount(0)
  await expect(strip(page)).toHaveCount(0)
  const picker = await openPicker(page, false)
  await picker.getByRole('option', { name: /Set default views/ }).click()
  await expect(strip(page)).toContainText(
    'This dependency would create a cycle.',
  )
  await expect(line(page, 'link-3-0')).toHaveCount(0)
  await expect(button(strip(page), 'Apply')).toHaveCount(0)
  await button(strip(page), 'Cancel').click()
  await expect(pane(page)).toBeFocused()
}
