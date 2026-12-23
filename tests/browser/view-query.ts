import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'
import { reorder } from './reorder'

export const viewPictures = [
  'toolbar',
  'panel',
  'group',
  'editor',
  'narrow',
  'unknown',
  'sort',
  'grouping',
  'empty-filter',
  'empty-sort',
  'empty-group',
  'page',
] as const
type Picture = (typeof viewPictures)[number]
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const filter = (page: Page) => button(page, /^Filter/)
const option = (page: Page, name: string) =>
  page.getByRole('option', { name, exact: true })
const combo = (page: Page, name: string) =>
  page.getByRole('combobox', { name, exact: true })
const panel = (page: Page) => page.getByRole('dialog').first()

async function focus(target: Locator) {
  await expect(target).toBeFocused()
  await expect(target).toBeInViewport({ ratio: 1 })
}
async function open(
  page: Page,
  book: string,
  story = 'with-grid',
  width = 1280,
) {
  await page.setViewportSize({ width, height: 680 })
  await openForm(page, book, 'viewtoolbar--' + story)
  await expect(filter(page)).toBeVisible()
}
async function pauseStory(page: Page, book: string, story = 'with-grid') {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await open(page, book, story)
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
}
// In Firefox, fill() ends a composition on its own.
async function compose(input: Locator, text: string) {
  await input.dispatchEvent('compositionstart')
  await input.pressSequentially(text)
}
async function closeList(page: Page) {
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(panel(page)).toBeVisible()
}
async function dismiss(page: Page) {
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
type Action = 'Filter' | 'Sort' | 'Group'
async function fieldList(page: Page, action: Action) {
  await focus(combo(page, 'Search fields'))
  const popup = page.getByRole('dialog')
  await expect(popup).toHaveAccessibleName(action)
  await expect(popup.getByRole('listbox')).toBeVisible()
  await expect(popup.getByRole('combobox')).toHaveCount(1)
  await expect(
    popup.getByRole('button', { name: /^(Add|Move|Remove|Clear)/ }),
  ).toHaveCount(0)
}
async function chooseTitle(page: Page, action: Action) {
  await fieldList(page, action)
  const monitor = await panel(page).evaluateHandle(async (node) => {
    await Promise.all(node.getAnimations().map((a) => a.finished))
    const before = node.getBoundingClientRect()
    const failures = new Set<string>()
    let frame: number
    function checkFocus() {
      if (!node.contains(document.activeElement))
        failures.add('focus left the dialog')
    }
    function sample() {
      checkFocus()
      const rows = node.querySelector('[data-filter-panel]')
      const list = node.querySelector('[role=listbox]')
      if (!!rows === !!list)
        failures.add('expected exactly one of list and panel')
      if (
        !node.isConnected ||
        document.querySelectorAll('[role=dialog]').length !== 1
      )
        failures.add('dialog replaced or stacked')
      frame = requestAnimationFrame(sample)
    }
    document.addEventListener('focusin', checkFocus)
    sample()
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('focusin', checkFocus)
      checkFocus()
      const after = node.getBoundingClientRect()
      return {
        connected: node.isConnected,
        failures: [...failures],
        sameCorner: after.x === before.x && after.y === before.y,
        wider: after.width > before.width,
      }
    }
  })
  await option(page, 'Title').click()
  await focus(
    action === 'Filter'
      ? page.getByRole('textbox', { name: 'Title value' })
      : action === 'Sort'
        ? combo(page, 'Direction for Title')
        : button(page, 'Add group'),
  )
  await expect(combo(page, 'Field')).toHaveText('Title')
  expect(await monitor.evaluate((finish) => finish())).toEqual({
    connected: true,
    failures: [],
    sameCorner: true,
    wider: true,
  })
}
async function cancelRow(page: Page, add: Locator, count: number) {
  await add.click()
  await focus(combo(page, 'Search fields'))
  await expect(combo(page, 'Field')).toHaveCount(count + 1)
  await closeList(page)
  await focus(add)
  await expect(combo(page, 'Field')).toHaveCount(count)
}
function firstField(action: Action) {
  return async (page: Page, book: string) => {
    await open(page, book, 'empty')
    await button(page, action).click()
    await chooseTitle(page, action)
    const add =
      action === 'Filter'
        ? 'Add condition'
        : action === 'Sort'
          ? 'Add sort'
          : 'Add group'
    await cancelRow(page, button(page, add), 1)
    await button(page, 'Remove Title').click()
    await fieldList(page, action)
    await dismiss(page)
    await focus(button(page, action))
  }
}
function outside(action: Action) {
  return async (page: Page, book: string) => {
    await pauseStory(page, book, 'saved-view')
    await button(page, 'Switch view').click()
    await button(page, new RegExp('^' + action + ' 1 ')).click()
    await expect(combo(page, 'Field')).toHaveText('Status')
    await page.clock.fastForward(410)
    await page.clock.resume()
    await fieldList(page, action)
    await dismiss(page)
    await focus(button(page, action))
  }
}
async function done(page: Page) {
  await filter(page).click()
  await option(page, 'Status').click()
  await option(page, 'Done').click()
  await closeList(page)
  await dismiss(page)
}
async function order(
  page: Page,
  mode: 'sort' | 'group',
  fields: string[],
  zh = false,
) {
  const sorting = mode === 'sort'
  await button(
    page,
    sorting ? (zh ? '排序' : 'Sort') : zh ? '分组' : 'Group',
  ).click()
  const add = button(
    page,
    sorting ? (zh ? '添加排序' : 'Add sort') : zh ? '添加分组' : 'Add group',
  )
  for (const [i, field] of fields.entries()) {
    if (i > 0) await add.click()
    await option(page, field).click()
    await expect(page.getByRole('listbox')).toHaveCount(0)
  }
}
async function preparePage(page: Page, zh: boolean, action: Locator) {
  await action.click()
  for (const field of zh
    ? ['预估工时', '截止日期']
    : ['Estimate', 'Due date']) {
    if (field === 'Due date' || field === '截止日期')
      await button(page, zh ? '添加条件' : 'Add condition').click()
    await option(page, field).click()
    await combo(page, field + (zh ? '的运算符' : ' operator')).click()
    await option(page, zh ? '不为空' : 'is not empty').click()
  }
  await dismiss(page)
  await order(page, 'sort', [zh ? '截止日期' : 'Due date'], zh)
  await dismiss(page)
  await order(page, 'group', [zh ? '状态' : 'Status'], zh)
  await dismiss(page)
  await page.mouse.move(0, 0)
  await expect(page.getByRole('grid')).toHaveAttribute('aria-rowcount', '500')
}
export async function picture(
  page: Page,
  story: string,
  state: Picture,
  theme: string,
  density: string,
  locale: string,
) {
  const empty = state.startsWith('empty-')
  const example = empty
    ? 'empty'
    : state === 'page'
      ? 'with-grid'
      : state === 'narrow' || state === 'unknown'
        ? state
        : 'panel'
  await page.setViewportSize({
    width: empty
      ? 800
      : state === 'narrow'
        ? 512
        : state === 'unknown'
          ? 960
          : 1280,
    height: empty
      ? 340
      : state === 'page'
        ? 720
        : state === 'sort' || state === 'grouping'
          ? 450
          : state === 'group'
            ? 600
            : state === 'panel'
              ? 430
              : state === 'editor'
                ? 280
                : 150,
  })
  const scope = await openForm(
    page,
    story,
    'viewtoolbar--' + example,
    theme,
    density,
    locale,
  )
  const zh = locale === 'zh-CN'
  const action = button(page, zh ? /^筛选/ : /^Filter/)
  await expect(action).toBeVisible()
  if (empty) {
    const name =
      state === 'empty-filter'
        ? zh
          ? '筛选'
          : 'Filter'
        : state === 'empty-sort'
          ? zh
            ? '排序'
            : 'Sort'
          : zh
            ? '分组'
            : 'Group'
    await button(page, name).click()
    await focus(combo(page, zh ? '搜索字段' : 'Search fields'))
    await expect(page.getByRole('dialog')).toHaveAccessibleName(name)
    await page.mouse.move(0, 0)
  }
  if (state === 'page') await preparePage(page, zh, action)
  if (state === 'sort' || state === 'grouping') {
    if (state === 'sort')
      await order(
        page,
        'sort',
        zh
          ? ['状态', '截止日期', '预估工时']
          : ['Status', 'Due date', 'Estimate'],
        zh,
      )
    else
      await order(
        page,
        'group',
        zh ? ['负责人', '状态'] : ['Assignee', 'Status'],
        zh,
      )
    await page.mouse.move(0, 0)
  }
  if (state === 'editor')
    await button(page, zh ? /^状态 是/ : /^Status is/).click()
  if (state === 'panel' || state === 'group') await action.click()
  if (state === 'panel')
    await button(page, zh ? '移除条件组' : 'Remove group').click()
  if (state === 'panel' || state === 'group' || state === 'editor')
    await expect(panel(page)).toBeVisible()
  return scope
}

export const viewFlows = {
  reorder,
  filterField: firstField('Filter'),
  sortField: firstField('Sort'),
  groupField: firstField('Group'),
  outsideFilter: outside('Filter'),
  outsideSort: outside('Sort'),
  outsideGroup: outside('Group'),
  async escape(page: Page, book: string) {
    await open(page, book, 'empty')
    for (const name of ['Filter', 'Sort', 'Group'] as const) {
      const trigger = button(page, name)
      await trigger.press('Enter')
      await fieldList(page, name)
      await dismiss(page)
      await focus(trigger)
    }
  },
  async sortKeys(page: Page, book: string) {
    await open(page, book)
    await button(page, 'Sort').press('Enter')
    await fieldList(page, 'Sort')
    await page.keyboard.type('Stat')
    await page.keyboard.press('Enter')
    const direction = combo(page, 'Direction for Status')
    await focus(direction)
    await page.keyboard.press('Enter')
    await focus(option(page, 'First to last'))
    await page.keyboard.press('End')
    await focus(option(page, 'Last to first'))
    await page.keyboard.press('Enter')
    await expect(direction).toHaveText('Last to first')
    await focus(direction)
    await dismiss(page)
    await focus(button(page, 'Sort 1 field'))
    await expect(
      page.getByRole('columnheader', { name: 'Status' }),
    ).toHaveAttribute('aria-sort', 'descending')
  },
  async fieldComposition(page: Page, book: string) {
    await open(page, book, 'empty')
    await filter(page).click()
    const search = combo(page, 'Search fields')
    await focus(search)
    await compose(search, 'Tit')
    await search.press('Enter')
    await focus(search)
    await expect(option(page, 'Title')).toBeVisible()
    await search.dispatchEvent('compositionend')
    await search.press('Enter')
    await focus(page.getByRole('textbox', { name: 'Title value' }))
  },
  async overflow(page: Page, book: string) {
    await open(page, book, 'narrow', 760)
    const more = button(page, /more filter/)
    await more.click()
    await button(page, 'Clear all').click()
    await expect(more).toHaveCount(0)
    await chooseTitle(page, 'Filter')
    await button(page, 'Remove Title').click()
    await fieldList(page, 'Filter')
    await dismiss(page)
    await focus(button(page, 'Filter'))
  },
  async cancelCondition(page: Page, book: string) {
    await open(page, book, 'panel')
    await filter(page).click()
    await cancelRow(page, button(page, 'Add condition').first(), 5)
    await cancelRow(page, button(page, 'Add group'), 5)
    await expect(button(page, 'Remove group')).toHaveCount(1)
    await expect(button(page, 'Filter 5 conditions')).toBeVisible()
  },
  async ordering(page: Page, book: string) {
    await open(page, book)
    await button(page, 'Sort').click()
    await focus(combo(page, 'Search fields'))
    await expect(button(page, 'Sort')).toBeVisible()
    await option(page, 'Status').click()
    await combo(page, 'Direction for Status').click()
    await option(page, 'Last to first').click()
    await button(page, 'Add sort').click()
    await focus(combo(page, 'Search fields'))
    await expect(option(page, 'Status')).toHaveCount(0)
    await expect(button(page, 'Sort 1 field')).toBeVisible()
    await option(page, 'Title').click()
    await dismiss(page)
    await focus(button(page, 'Sort 2 fields'))
    const grid = page.getByRole('grid')
    await expect(
      grid.getByRole('columnheader', { name: 'Status' }),
    ).toHaveAttribute('aria-sort', 'descending')
    await grid.getByRole('button', { name: 'Estimate', exact: true }).click()
    await expect(button(page, 'Sort 1 field')).toBeVisible()
    await expect(
      grid.getByRole('columnheader', { name: 'Estimate' }),
    ).toHaveAttribute('aria-sort', 'ascending')
    await grid.getByRole('button', { name: 'Estimate', exact: true }).click()
    await expect(grid.getByRole('rowheader').first()).toHaveText(/WEB-10$/)
  },
  async levels(page: Page, book: string) {
    await open(page, book)
    await order(page, 'group', ['Status', 'Assignee', 'Due date'])
    await expect(button(page, 'Add group')).toBeDisabled()
    await expect(page.getByText('Group by up to 3 fields.')).toBeVisible()
    await expect(button(page, 'Group 3 levels')).toBeVisible()
    const grip = button(page, 'Move Status')
    await grip.focus()
    for (const key of [
      'ArrowDown',
      'ArrowDown',
      'ArrowUp',
      'ArrowUp',
      'ArrowDown',
      'ArrowDown',
    ])
      await page.keyboard.press(key)
    await focus(grip)
    await expect(combo(page, 'Field')).toHaveText([
      'Assignee',
      'Due date',
      'Status',
    ])
    await expect(panel(page).getByText('Status, position 3 of 3')).toBeVisible()
    await button(page, 'Remove Due date').click()
    await focus(combo(page, 'Field').nth(1))
    await button(page, 'Remove Assignee').click()
    await focus(combo(page, 'Field'))
    await expect(page.getByRole('grid')).toHaveAttribute('aria-rowcount', '607')
    await button(page, 'Remove Status').click()
    await fieldList(page, 'Group')
  },
  async drag(page: Page, book: string) {
    await open(page, book, 'panel')
    await order(page, 'sort', ['Status', 'Title', 'Due date'])
    await expect(button(page, 'Add sort')).toBeDisabled()
    const grip = button(page, 'Move Status')
    const handle = await grip.elementHandle()
    await panel(page).evaluate(async (node) => {
      await Promise.all(
        node
          .getAnimations({ subtree: true })
          .map((animation) => animation.finished),
      )
    })
    const from = await handle.boundingBox()
    const to = await button(page, 'Move Due date').boundingBox()
    if (!from || !to) throw Error('Missing grip')
    const x = from.x + from.width / 2
    const position = () =>
      handle.evaluate((node) =>
        node.isConnected ? node.getBoundingClientRect().y : null,
      )
    for (const cancel of [true, false]) {
      await page.mouse.move(x, from.y + from.height / 3)
      await page.mouse.down()
      expect(await position()).toBe(from.y)
      await page.mouse.move(x, to.y + from.height / 3)
      await expect.poll(position).toBe(to.y)
      if (cancel) await page.keyboard.press('Escape')
      await page.mouse.up()
      await expect.poll(position).toBe(cancel ? from.y : to.y)
      await expect(combo(page, 'Field')).toHaveText(
        cancel
          ? ['Status', 'Title', 'Due date']
          : ['Title', 'Due date', 'Status'],
      )
    }
    await focus(grip)
  },
  async missing(page: Page, book: string) {
    await open(page, book, 'unknown')
    for (const name of ['Sort 1 field', 'Group 1 level']) {
      await button(page, name).click()
      await expect(
        panel(page).getByText('Unknown field', { exact: true }),
      ).toBeVisible()
      await expect(panel(page).getByRole('combobox')).toHaveCount(0)
      const remove = panel(page).getByRole('button', {
        name: 'Remove Unknown field',
      })
      await focus(remove)
      await remove.click()
      await fieldList(page, name.startsWith('Sort') ? 'Sort' : 'Group')
      await dismiss(page)
    }
  },
  async mouse(page: Page, book: string) {
    await open(page, book)
    await done(page)
    await focus(filter(page))
    await expect(filter(page)).toHaveAccessibleName('Filter 1 condition')
    await expect(page.getByRole('grid')).toHaveAttribute('aria-rowcount', '101')
  },
  async editor(page: Page, book: string) {
    await open(page, book, 'panel')
    await button(page, 'Status is In progress').click()
    await combo(page, 'Status value').click()
    await option(page, 'Done').click()
    await closeList(page)
    await dismiss(page)
    const chip = button(page, /^Status is In progress.*Done/)
    await focus(chip)
    await chip.click()
    await button(page, 'Remove').click()
    await focus(button(page, 'Title contains plan'))
  },
  async keyboard(page: Page, book: string) {
    await open(page, book)
    await filter(page).press('Enter')
    const field = combo(page, 'Search fields')
    await focus(field)
    await field.fill('Stat')
    await field.press('Enter')
    const value = combo(page, 'Search values')
    await focus(value)
    await value.fill('Done')
    await value.press('Enter')
    await closeList(page)
    await dismiss(page)
    await focus(filter(page))
    await page.keyboard.press('ArrowRight')
    await focus(button(page, 'Sort'))
    await page.keyboard.press('ArrowRight')
    await focus(button(page, 'Group'))
    await page.keyboard.press('ArrowRight')
    const chip = button(page, 'Status is Done')
    await focus(chip)
    await chip.press('End')
    await focus(page.getByRole('searchbox'))
    await page.keyboard.press('ArrowLeft')
    await focus(chip)
    await chip.press('Delete')
    await focus(filter(page))
  },
  async chips(page: Page, book: string) {
    await open(page, book, 'panel')
    await button(page, 'Remove Title contains plan').click()
    await focus(button(page, 'Estimate ≥ 3'))
    await page.keyboard.press('End')
    await page.keyboard.press('ArrowLeft')
    await focus(button(page, 'Any of 2 conditions'))
    await page.keyboard.press('Backspace')
    await focus(button(page, 'Estimate ≥ 3'))
    await page.keyboard.press('Home')
    await focus(filter(page))
  },
  async widths(page: Page, book: string) {
    await open(page, book, 'panel')
    await expect(button(page, /more filter/)).toHaveCount(0)
    await page.setViewportSize({ width: 760, height: 650 })
    await expect(page.getByRole('searchbox')).toBeVisible()
    await button(page, /more filter/).click()
    await expect(button(page, 'Remove group')).toBeVisible()
    await dismiss(page)
    await page.setViewportSize({ width: 460, height: 650 })
    await button(page, 'Search work items').click()
    await focus(page.getByRole('searchbox'))
    await page.keyboard.type('WEB')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('searchbox')).toHaveValue('')
    await page.keyboard.press('Escape')
    await focus(button(page, 'Search work items'))
    await filter(page).click()
    const operator = combo(page, 'Title operator')
    const input = page.getByRole('textbox', { name: 'Title value' })
    await expect(input).toBeVisible()
    const field = await input.elementHandle()
    const op = await operator.elementHandle()
    const offset = () =>
      page.evaluate(
        ([a, b]) => {
          if (!a.isConnected || !b.isConnected)
            throw new Error('Disconnected controls')
          return a.getBoundingClientRect().y - b.getBoundingClientRect().y
        },
        [field, op] as const,
      )
    await expect.poll(offset).toBeGreaterThan(0)
    await page.setViewportSize({ width: 1280, height: 650 })
    await expect.poll(offset).toBe(0)
    await dismiss(page)
    await expect(button(page, 'Any of 2 conditions')).toBeVisible()
  },
  async groups(page: Page, book: string) {
    await open(page, book, 'panel')
    await filter(page).click()
    await button(page, 'Add group').click()
    await option(page, 'Status').click()
    await option(page, 'Done').click()
    await closeList(page)
    await expect(button(page, 'Add group')).toBeDisabled()
    await expect(button(page, 'Add condition').first()).toBeDisabled()
    await button(page, 'Remove group').last().click()
    await focus(combo(page, 'Field').nth(3))
  },
  async removeCondition(page: Page, book: string) {
    await open(page, book, 'panel')
    await filter(page).click()
    await button(page, 'Remove Title').click()
    await focus(combo(page, 'Field').nth(1))
    await expect(combo(page, 'Field').nth(1)).toContainText('Estimate')
    await button(page, 'Clear all').click()
    await fieldList(page, 'Filter')
    await dismiss(page)
    await focus(filter(page))
  },
  async composition(page: Page, book: string) {
    await open(page, book)
    await filter(page).click()
    await option(page, 'Title').click()
    const input = page.getByRole('textbox', { name: 'Title value' })
    await focus(input)
    await compose(input, 'plan')
    await input.press('Enter')
    await expect(filter(page)).toHaveAccessibleName('Filter')
    await input.dispatchEvent('compositionend')
    await expect(button(page, 'Title contains plan')).toBeVisible()
    await input.fill('draft')
    await dismiss(page)
    await expect(button(page, 'Title contains draft')).toBeVisible()
  },
  async draft(page: Page, book: string) {
    await pauseStory(page, book)
    await button(page, 'Switch view').click()
    await filter(page).click()
    await option(page, 'Estimate').click()
    const input = page.getByRole('textbox', { name: 'Estimate value' })
    await input.fill('3')
    await input.press('Enter')
    await input.fill('wrong')
    await expect(page.getByText('Enter a number')).toHaveCount(0)
    await page.clock.fastForward(310)
    await expect(page.getByText('Enter a number')).toBeVisible()
    await expect(filter(page)).toHaveAccessibleName('Filter')
    await expect(input).toHaveValue('wrong')
    await page.clock.fastForward(100)
    await expect(input).toHaveCount(0)
    await expect(combo(page, 'Status value')).toContainText('Done')
  },
  async busy(page: Page, book: string) {
    await pauseStory(page, book)
    const action = filter(page)
    const search = page.getByRole('searchbox')
    const spinner = action.getByLabel('Loading work items')
    const position = await action.evaluateHandle((node) => ({
      node,
      rect: node.getBoundingClientRect(),
    }))
    await search.fill('WEB-600')
    await search.press('Enter')
    await page.clock.fastForward(299)
    await expect(spinner).toHaveCount(0)
    await page.clock.fastForward(1)
    await expect(spinner).toBeVisible()
    await expect(action).toBeEnabled()
    expect(
      await position.evaluate(({ node, rect }) => {
        const after = node.getBoundingClientRect()
        return (
          node.isConnected &&
          after.x === rect.x &&
          after.width === rect.width &&
          after.height === rect.height &&
          after.y === rect.y
        )
      }),
    ).toBe(true)
    await page.clock.fastForward(100)
    await expect(spinner).toHaveCount(0)
    await focus(search)
  },
  async people(page: Page, book: string) {
    await open(page, book, 'panel', 1280)
    await filter(page).click()
    await button(page, 'Add condition').last().click()
    await option(page, 'Assignee').click()
    await focus(combo(page, 'Search people'))
    await expect(page.getByRole('option').first()).toHaveAccessibleName('Me')
    await option(page, 'Me').click()
    await closeList(page)
    await dismiss(page)
    await expect(button(page, 'Assignee is Me')).toBeVisible()
  },
  async response(page: Page, book: string) {
    await open(page, book)
    await filter(page).click()
    await option(page, 'Status').click()
    await option(page, 'Done').click()
    await closeList(page)
    await button(page, 'Add condition').click()
    await option(page, 'Title').click()
    const input = page.getByRole('textbox', { name: 'Title value' })
    await focus(input)
    await compose(input, 'planning')
    await expect(page.getByRole('grid')).toHaveAttribute('aria-rowcount', '101')
    await expect(input).toHaveValue('planning')
    await focus(input)
    await input.dispatchEvent('compositionend')
    await input.press('Enter')
    await expect(button(page, 'Title contains planning')).toBeVisible()
    await filter(page).click()
    await expect(panel(page)).toHaveCount(0)
  },
  async calendar(page: Page, book: string) {
    await open(page, book, 'panel')
    await filter(page).click()
    await combo(page, 'Due date operator').click()
    await option(page, 'is between').click()
    const trigger = button(page, /^Due date value/)
    await expect(trigger).toContainText('Choose dates')
    await trigger.click()
    const start = page.getByRole('textbox', { name: 'Start' })
    const end = page.getByRole('textbox', { name: 'End' })
    async function fill(from: string, to: string) {
      await focus(start)
      await start.fill(from)
      await end.fill(to)
    }
    await fill('2026-01-03', '2026-01-08')
    await page.keyboard.press('Escape')
    await focus(trigger)
    await expect(trigger).toContainText('Choose dates')
    await trigger.click()
    await fill('2026-01-03', '2026-01-08')
    await page.keyboard.press('Enter')
    await focus(trigger)
    await expect(trigger).toContainText('2026-01-08')
    // Leaving with an end before the start keeps the dates.
    await trigger.click()
    await fill('2026-01-09', '2026-01-02')
    await combo(page, 'Due date operator').focus()
    await expect(start).toHaveCount(0)
    await expect(trigger).toContainText('2026-01-08')
    await expect
      .poll(() =>
        trigger
          .getByText(/2026-01-08/)
          .evaluate((node) => node.scrollWidth <= node.clientWidth),
      )
      .toBe(true)
    await dismiss(page)
  },
  async unfinished(page: Page, book: string) {
    await open(page, book, 'panel')
    const chip = button(page, 'Title contains plan')
    await chip.click()
    const input = page.getByRole('textbox', { name: 'Title value' })
    await input.fill('')
    await input.press('Enter')
    await expect(filter(page)).toHaveAccessibleName('Filter 4 conditions')
    await expect(chip).toBeVisible()
    await dismiss(page)
    await expect(chip).toHaveCount(0)
    await focus(button(page, 'Estimate ≥ 3'))
  },
  async search(page: Page, book: string) {
    await open(page, book)
    const input = page.getByRole('searchbox')
    await input.fill('WEB-600')
    await input.press('Enter')
    await expect(page.getByRole('grid')).toHaveAttribute('aria-rowcount', '2')
    await input.press('ArrowLeft')
    await focus(input)
    await button(page, 'Clear search').click()
    await expect(input).toHaveValue('')
    await focus(input)
    await input.fill('WEB')
    await input.press('Escape')
    await expect(input).toHaveValue('')
    await input.press('Escape')
    await focus(filter(page))
  },
  async unknown(page: Page, book: string) {
    await open(page, book, 'unknown')
    await button(page, 'Unknown field').click()
    await focus(button(page, 'Remove'))
    await expect(page.getByRole('combobox')).toHaveCount(0)
    await button(page, 'Remove').click()
    await focus(button(page, 'Status Unknown value'))
    await page.keyboard.press('Delete')
    await focus(filter(page))
  },
}
