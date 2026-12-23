import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'
import { expectActive } from './grid-editing'
import { active as activeCard } from './board'
import { settled } from './settled'

export const drawerPictures = [
  'item',
  'scrolled',
  'narrow',
  'loading',
  'failed',
] as const
const desktop = { width: 1440, height: 800 }

const body = (page: Page) =>
  page.locator('[data-detail-drawer] [data-pane-body]')
const row = (grid: Locator, index: number) =>
  grid.locator('tr[data-index="' + String(index) + '"]')
const title = (grid: Locator, index: number) =>
  row(grid, index).getByRole('rowheader')
const button = (drawer: Locator, name: string) =>
  drawer.getByRole('button', { name, exact: true })

async function focused(target: Locator) {
  await expect(target).toBeFocused()
  await expect(target).toBeInViewport({ ratio: 1 })
}

async function opened(drawer: Locator) {
  await expect(drawer).toBeVisible()
  await settled(drawer)
  await focused(drawer)
}

async function bottom(list: Locator) {
  await list.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
}

export async function drawerPicture(
  page: Page,
  book: string,
  state: (typeof drawerPictures)[number] | 'keyboard',
  theme: string,
  density: string,
  locale: string,
) {
  await page.setViewportSize({
    width: state === 'narrow' ? 420 : desktop.width,
    height: state === 'scrolled' ? 680 : state === 'narrow' ? 800 : 900,
  })
  const story = state === 'loading' || state === 'failed' ? state : 'item'
  const scope = await openForm(
    page,
    book,
    'detail-drawer--' + story,
    theme,
    density,
    locale,
  )
  const drawer = page.getByRole('dialog')
  await opened(drawer)
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  const grid = page.getByRole('grid')
  await expect(grid).toBeFocused()
  if (state === 'keyboard') {
    await page.keyboard.press('Home')
    await page.keyboard.press('ArrowRight')
    await expectActive(grid, title(grid, 2))
    await page.keyboard.press('Enter')
  } else {
    await title(grid, 2).getByRole('button').click()
  }
  await page.mouse.move(0, 0)
  await expect(drawer).toHaveAccessibleName(/^WEB-1003\b/)
  await opened(drawer)
  await expect(drawer).toHaveCSS(
    'outline-style',
    state === 'keyboard' ? 'solid' : 'none',
  )
  await expect(drawer).toHaveCSS(
    'outline-width',
    state === 'keyboard' ? '2px' : '0px',
  )
  return scope
}

export async function scrollDrawer(page: Page) {
  await bottom(body(page))
  await expect
    .poll(() => body(page).evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
  await expect(page.locator('[data-drawer-footer]')).toHaveCSS(
    'border-top-color',
    'rgba(0, 0, 0, 0)',
  )
}

async function open(page: Page, book: string, size = desktop) {
  await page.setViewportSize(size)
  await openForm(page, book, 'detail-drawer--item')
  const drawer = page.getByRole('dialog')
  await opened(drawer)
  await expect(drawer).toHaveAccessibleName('WEB-1003 Add saved filters')
  const grid = page.getByRole('grid', { name: 'Work items' })
  return {
    drawer,
    grid,
    follow: button(drawer, 'Follow item'),
    close: button(drawer, 'Close'),
  }
}

async function opening(page: Page, book: string) {
  const { drawer, grid, follow, close } = await open(page, book)
  await close.click()
  await expect(drawer).toHaveCount(0)
  await expect(grid).toBeFocused()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowUp')
  await expectActive(grid, title(grid, 1))
  await expect(title(grid, 1)).toHaveCSS('outline-width', '2px')
  await page.keyboard.press('Enter')
  await expect(drawer).toHaveAccessibleName(
    'WEB-1002 Refresh the project dashboard',
  )
  await opened(drawer)
  await expect(title(grid, 1)).toHaveCSS('outline-style', 'none')
  await page.keyboard.press('Tab')
  await focused(follow)
  await page.keyboard.press('Tab')
  await focused(button(drawer, 'More actions'))
  await page.keyboard.press('Tab')
  await focused(close)
  await expect(page.getByRole('tooltip')).toHaveText('Close')
  await page.keyboard.press('Enter')
  await expect(drawer).toHaveCount(0)
  await expectActive(grid, title(grid, 1))
  await expect(title(grid, 1)).toHaveCSS('outline-width', '2px')
}

async function pointer(page: Page, book: string) {
  const { drawer, grid } = await open(page, book)
  const original = await drawer.elementHandle()
  const plan = title(grid, 0).getByRole('button', {
    name: 'Prepare the release plan',
  })
  await plan.click()
  await expect(drawer).toHaveAccessibleName('WEB-1001 Prepare the release plan')
  await focused(drawer)
  expect(await original.evaluate((el) => el.isConnected)).toBe(true)
  await plan.click()
  await focused(drawer)
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expectActive(grid, title(grid, 0))
  await plan.click()
  await focused(drawer)
  await expect(drawer).toHaveAccessibleName('WEB-1001 Prepare the release plan')
}

async function sorting(page: Page, book: string) {
  const { drawer, grid } = await open(page, book)
  await grid.getByRole('button', { name: 'Title', exact: true }).click()
  await expect(row(grid, 0)).toContainText('WEB-11000')
  await expect
    .poll(() => grid.evaluate((el) => el.contains(document.activeElement)))
    .toBe(true)
  await expect(drawer).toHaveAccessibleName('WEB-1003 Add saved filters')
  await bottom(grid)
  await expect(title(grid, 9997)).toBeInViewport({ ratio: 1 })
  await expect(title(grid, 9997)).toHaveText('Add saved filters')
  await expect(row(grid, 9997)).toHaveAttribute('aria-current', 'true')
  await expect
    .poll(() => grid.evaluate((el) => el.contains(document.activeElement)))
    .toBe(true)
}

async function following(page: Page, book: string) {
  const { drawer, grid, close } = await open(page, book)
  await bottom(grid)
  await expect(title(grid, 9999)).toBeInViewport()
  await expect(title(grid, 2)).not.toBeInViewport()
  await focused(drawer)
  await close.click()
  await expect(drawer).toHaveCount(0)
  await expect(grid).toBeFocused()
  await expect(title(grid, 2)).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  await expectActive(grid, title(grid, 3))
}

async function gridWork(page: Page, book: string) {
  const { drawer, grid } = await open(page, book)
  const first = row(grid, 0)
  const select = first.getByRole('checkbox')
  await select.click()
  await expect(select).toBeChecked()
  await expect(first).toHaveAttribute('aria-selected', 'true')
  await expect(grid).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(drawer).toBeVisible()
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  await expectActive(grid, title(grid, 0))
  await page.keyboard.press('F2')
  const editor = grid.getByRole('textbox')
  await focused(editor)
  await editor.fill('Draft')
  await page.keyboard.press('Escape')
  await expectActive(grid, title(grid, 0))
  await expect(title(grid, 0)).toHaveText('Prepare the release plan')
  await page.keyboard.press('F2')
  await editor.fill('Quarterly plan')
  await editor.press('Enter')
  await expect(
    title(grid, 0).getByRole('button', { name: 'Quarterly plan' }),
  ).toBeInViewport()
  await expect(grid).toBeFocused()
  await expect(drawer).toHaveAccessibleName('WEB-1003 Add saved filters')
}

async function escape(page: Page, book: string) {
  const { drawer, grid } = await open(page, book)
  const priority = drawer.getByRole('button', { name: /^Edit priority\b/ })
  await priority.click()
  const control = drawer.getByRole('combobox', { name: 'Priority' })
  await focused(control)
  await page.keyboard.press('Enter')
  const list = page.getByRole('listbox')
  await expect(list).toBeVisible()
  await expect(list.getByRole('option', { selected: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await focused(control)
  await page.keyboard.press('Escape')
  await focused(priority)
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(grid).toBeFocused()
  await expect(title(grid, 2)).toBeInViewport()
}

async function menu(page: Page, book: string) {
  const { drawer } = await open(page, book)
  const more = button(drawer, 'More actions')
  await more.press('Enter')
  const menu = page.getByRole('menu', { name: 'More actions' })
  await expect(menu).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await focused(more)
}

async function resizing(page: Page, book: string) {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const { drawer } = await open(page, book)
  const handle = drawer.getByRole('separator', { name: 'Resize details' })
  await expect(handle).toBeVisible()
  const original = await drawer.elementHandle()
  const size = async (width: number) => {
    await expect
      .poll(() =>
        original.evaluate((el) => {
          const { top, left, width, height } = el.getBoundingClientRect()
          return el.isConnected && { top, left, width, height }
        }),
      )
      .toEqual({
        top: 12,
        left: desktop.width - 12 - width,
        width,
        height: desktop.height - 24,
      })
    await expect(handle).toHaveAttribute('aria-valuenow', String(width))
  }
  await size(580)
  const box = await handle.boundingBox()
  if (!box) throw Error('Missing drawer handle')
  expect(box.width).toBeGreaterThanOrEqual(24)
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await focused(handle)
  await page.mouse.move(x - 54, y)
  await size(634)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await size(580)
  await focused(drawer)
  await expect(drawer).toHaveCSS('outline-width', '2px')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 50, y)
  await size(530)
  await page.mouse.up()
  await focused(drawer)
  await expect(drawer).toHaveCSS('outline-style', 'none')
  await drawer.getByRole('textbox').press('Tab')
  await focused(handle)
  await page.keyboard.press('ArrowLeft')
  await size(538)
  await page.keyboard.press('Shift+ArrowRight')
  await size(506)
  await page.keyboard.press('ArrowRight')
  await size(498)
  await page.keyboard.press('End')
  await size(720)
  await page.keyboard.press('Home')
  await size(480)
  await page.keyboard.press('Shift+ArrowRight')
  await size(480)
  await focused(handle)
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
}

async function modal(page: Page, book: string) {
  const { drawer, grid, follow, close } = await open(page, book, {
    width: 959,
    height: 800,
  })
  await expect(drawer).toHaveCSS('width', '959px')
  await expect(
    drawer.getByRole('separator', { name: 'Resize details' }),
  ).toHaveCount(0)
  await page.keyboard.press('Tab')
  await focused(follow)
  await page.keyboard.press('Shift+Tab')
  await expect(drawer.locator('[data-drawer-footer] :focus')).toBeVisible()
  await page.keyboard.press('Tab')
  await focused(follow)
  await close.click()
  await expect(drawer).toHaveCount(0)
  await expect(grid).toBeFocused()
}

async function scrolling(page: Page, book: string) {
  const { drawer, grid } = await open(page, book, { width: 1440, height: 520 })
  await page.evaluate(() => document.fonts.ready)
  const header = drawer.locator('[data-drawer-header]')
  const footer = drawer.locator('[data-drawer-footer]')
  const paint = await drawer.evaluate((el) => {
    const line = document.createElement('span')
    line.style.color = 'var(--border-subtle)'
    el.append(line)
    const color = getComputedStyle(line).color
    line.remove()
    return color
  })
  const clear = 'rgba(0, 0, 0, 0)'
  async function lines(above: boolean, below: boolean) {
    await expect(header).toHaveCSS('border-bottom-color', above ? paint : clear)
    await expect(footer).toHaveCSS('border-top-color', below ? paint : clear)
  }
  await lines(false, true)
  const geometry = await drawer.evaluateHandle((el) => {
    const frame = [el, el.querySelector('[data-drawer-header]')]
    return () => {
      if (!frame.every((part) => part?.isConnected === true))
        throw Error('Drawer frame was replaced')
      // The footer belongs to the item, so another item brings its own.
      const footer = el.querySelector('[data-drawer-footer]')
      return [...frame, footer].map((part) => {
        if (!part) throw Error('No footer')
        const { x, y, width, height } = part.getBoundingClientRect()
        return { x, y, width, height }
      })
    }
  })
  const measure = () => geometry.evaluate((read) => read())
  const before = await measure()
  expect(before[1]?.height).toBe(52)
  await body(page).evaluate((el) => {
    el.scrollTop = 16
  })
  await lines(true, true)
  expect(await measure()).toEqual(before)
  await bottom(body(page))
  await lines(true, false)
  expect(await measure()).toEqual(before)
  await title(grid, 3).getByRole('button').click()
  await expect(drawer).toHaveAccessibleName('WEB-1004 Set default views')
  await focused(drawer)
  await lines(false, true)
  expect(await body(page).evaluate((el) => el.scrollTop)).toBe(0)
  expect(await measure()).toEqual(before)
}

async function board(page: Page, book: string) {
  await page.setViewportSize(desktop)
  await openForm(page, book, 'detail-drawer--board')
  const first = page.getByRole('option', { name: /^WEB-1\b/ })
  await expect(first).toBeVisible()
  const column = page.getByRole('listbox').filter({ has: first })
  await first.click()
  const drawer = page.getByRole('dialog', { name: /^WEB-\d+\b/ })
  await focused(drawer)
  await expect(drawer).toHaveAccessibleName(/^WEB-1\b/)
  await column.getByRole('option', { name: /^WEB-2\b/ }).click()
  await expect(drawer).toHaveAccessibleName(/^WEB-2\b/)
  await focused(drawer)
  await expect(
    column.getByRole('option', { name: /^WEB-2\b/ }),
  ).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await activeCard(column, /^WEB-2\b/)
  await page.keyboard.press('ArrowDown')
  await activeCard(column, /^WEB-3\b/)
}

async function related(page: Page, book: string) {
  const { drawer, grid } = await open(page, book)
  const link = button(drawer, 'WEB-11000 Ship weekly reports')
  await bottom(body(page))
  await link.focus()
  await focused(link)
  await expect
    .poll(() => body(page).evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
  await expect(title(grid, 9999)).not.toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(drawer).toHaveAccessibleName('WEB-11000 Ship weekly reports')
  await focused(drawer)
  await expect(
    body(page).getByRole('heading', { name: 'Ship weekly reports' }),
  ).toBeInViewport({ ratio: 1 })
  expect(await body(page).evaluate((el) => el.scrollTop)).toBe(0)
  await expect(title(grid, 9999)).toBeInViewport({ ratio: 1 })
  await expect(row(grid, 9999)).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(grid).toBeFocused()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await expectActive(grid, title(grid, 9999))
}

async function loading(page: Page, book: string) {
  await page.setViewportSize(desktop)
  await openForm(page, book, 'detail-drawer--loading')
  const drawer = page.getByRole('dialog')
  await opened(drawer)
  const announcement = drawer.getByText('Loading work item…')
  await expect(announcement).toBeAttached()
  await page.evaluate(() => document.fonts.ready)
  const title = drawer.getByRole('heading', {
    name: 'Add saved filters',
    exact: true,
  })
  const status = drawer.getByText('In progress', { exact: true })
  await expect(title).toBeInViewport({ ratio: 1 })
  await expect(status).toBeInViewport({ ratio: 1 })
  const heading = await title.elementHandle()
  const badge = await status.elementHandle()
  const measure = () =>
    page.evaluate(
      ({ heading, badge }) =>
        [heading, badge].map((el) => {
          if (!el.isConnected) throw Error('Item summary was replaced')
          const { x, y, width, height } = el.getBoundingClientRect()
          return { x, y, width, height }
        }),
      { heading, badge },
    )
  const before = await measure()
  await button(drawer, 'Load work item').click()
  await expect(announcement).toHaveCount(0)
  await expect(drawer.getByRole('tab', { name: 'Details' })).toBeVisible()
  expect(await measure()).toEqual(before)
}

async function retry(page: Page, book: string) {
  await page.setViewportSize(desktop)
  await openForm(page, book, 'detail-drawer--failed')
  const drawer = page.getByRole('dialog')
  await expect(drawer).toBeVisible()
  await button(drawer, 'Try again').press('Enter')
  await focused(drawer)
  await expect(
    drawer.getByRole('heading', { name: 'Add saved filters', exact: true }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('grid')).toBeFocused()
}

async function comment(page: Page, book: string) {
  const { drawer } = await open(page, book)
  const input = drawer.getByRole('textbox')
  const composerFrame = drawer.locator('[data-composer-frame]')
  await expect(input).toBeVisible()
  await expect(composerFrame).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const footer = drawer.locator('[data-drawer-footer]')
  const original = await footer.elementHandle()
  const height = await original.evaluate((el) => el.clientHeight)
  // The field takes the whole footer beside the avatar.
  const room = await footer.boundingBox()
  const field = await composerFrame.boundingBox()
  expect(field?.width).toBeGreaterThan((room?.width ?? 0) - 100)
  const note = 'Check the team filters. '.repeat(20).trim()
  await input.fill(note)
  await expect(input).toBeFocused()
  // The field grows with the text, but the footer stays the same element.
  await expect
    .poll(() =>
      original.evaluate((el) => (el.isConnected ? el.clientHeight : -1)),
    )
    .toBeGreaterThan(height)
  await button(drawer, 'Post comment').press('Enter')
  await focused(input)
  await expect(input).toHaveText('')
  await expect
    .poll(() =>
      original.evaluate((el) => (el.isConnected ? el.clientHeight : -1)),
    )
    .toBe(height)
  await expect(drawer.getByText(note, { exact: true })).toBeVisible()
}

// A draft belongs to its item, also when the next one opens at once.
async function draft(page: Page, book: string) {
  const { drawer, grid } = await open(page, book)
  const input = drawer.getByRole('textbox')
  async function show(row: number, name: string) {
    await title(grid, row).getByRole('button').click()
    await expect(drawer).toHaveAccessibleName(name)
  }
  await input.click()
  await page.keyboard.type('Ask **the team** first')
  await show(3, 'WEB-1004 Set default views')
  await expect(input).toHaveText('')
  await input.click()
  await page.keyboard.type('Another one')
  await show(2, 'WEB-1003 Add saved filters')
  await expect(input).toHaveText('Ask the team first')
  await expect(input.locator('strong')).toHaveText('the team')
  await show(3, 'WEB-1004 Set default views')
  await expect(input).toHaveText('Another one')
}

export const drawerFlows = {
  retry,
  loading,
  related,
  comment,
  draft,
  opening,
  pointer,
  sorting,
  following,
  gridWork,
  escape,
  menu,
  resizing,
  modal,
  scrolling,
  board,
}
