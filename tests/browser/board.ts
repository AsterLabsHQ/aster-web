import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'

export const boardPictures = [
  'board',
  'selection',
  'toolbar',
  'narrow',
] as const
type Picture = (typeof boardPictures)[number]
const card = (page: Page, n: number) =>
  page.getByRole('option', { name: new RegExp('^WEB-' + String(n) + '\\b') })
const firstColumn = (page: Page) =>
  page.getByRole('listbox', { name: 'In progress 4,000' })
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })

async function open(page: Page, book: string, story = 'board') {
  await page.setViewportSize({ width: 1312, height: 720 })
  await openForm(page, book, 'board--' + story)
  await expect(card(page, 1)).toBeVisible()
  return firstColumn(page)
}

async function active(column: Locator, name: RegExp) {
  await expect(column).toBeFocused()
  await expect
    .poll(() =>
      column.evaluate((el) => {
        const option = el.ownerDocument.getElementById(
          el.getAttribute('aria-activedescendant') ?? '',
        )
        if (
          !option ||
          !el.contains(option) ||
          option.getAttribute('role') !== 'option'
        )
          return null
        const bounds = option.getBoundingClientRect()
        const box = el.getBoundingClientRect()
        if (
          bounds.top < Math.max(0, box.top) ||
          bounds.bottom > Math.min(innerHeight, box.bottom) ||
          bounds.left < 0 ||
          bounds.right > innerWidth
        )
          return JSON.stringify({ bounds, box, innerWidth, innerHeight })
        return option.id
      }),
    )
    .toBe(await column.getByRole('option', { name }).getAttribute('id'))
  await expect(column.getByRole('option', { name })).toHaveAccessibleName(name)
}

export async function boardPicture(
  page: Page,
  book: string,
  state: Picture,
  theme: string,
  density: string,
  locale: string,
) {
  const narrow = state === 'narrow'
  await page.setViewportSize({ width: narrow ? 480 : 1312, height: 760 })
  const story =
    state === 'toolbar' ? 'with-toolbar' : narrow ? 'narrow' : 'board'
  const scope = await openForm(
    page,
    book,
    'board--' + story,
    theme,
    density,
    locale,
  )
  await expect(card(page, 1)).toBeVisible()
  if (!narrow) await expect(card(page, 4008)).toBeVisible()
  if (state === 'board') await alignment(card(page, 1))
  if (state === 'selection') {
    await card(page, 1).click({ modifiers: ['Control'] })
    await page.keyboard.press('Shift+ArrowDown')
    await expect(page.getByRole('option', { selected: true })).toHaveCount(2)
    await expect(page.getByRole('toolbar')).toBeVisible()
  }
  await page.mouse.move(0, 0)
  return scope
}

async function alignment(first: Locator) {
  const geometry = () =>
    first.locator('[data-board-card]').evaluate((el) => {
      function find(selector: string) {
        const child = el.querySelector(selector)
        if (!child) throw Error(selector)
        return child
      }
      function left(selector: string) {
        return find(selector).getBoundingClientRect().left
      }
      function baseline(selector: string) {
        const marker = document.createElement('span')
        marker.style.display = 'inline-block'
        find(selector).append(marker)
        const y = marker.getBoundingClientRect().bottom
        marker.remove()
        return y
      }
      const add = el
        .closest('[data-board-column]')
        ?.querySelector('[data-board-collapse] + button')
      if (!add) throw Error('Missing column action')
      return {
        addRight: add.getBoundingClientRect().right,
        cardRight: el.getBoundingClientRect().right,
        title: left(':scope > .line-clamp-2'),
        tag: left('.flex-wrap [class*="bg-option-"]'),
        avatar: left('.rounded-full'),
        key: left(':scope > :first-child > .truncate'),
        keyBaseline: baseline(':scope > :first-child > .truncate'),
        priorityBaseline: baseline(
          ':scope > :first-child [class*="bg-option-"] .truncate',
        ),
      }
    })
  const before = await geometry()
  const left = (selector: string) =>
    first.locator(selector).evaluate((el) => el.getBoundingClientRect().left)
  const icon = first.locator('.bg-type-requirement')
  expect(
    before.key -
      (await icon.evaluate((el) => el.getBoundingClientRect().right)),
  ).toBe(8)
  expect(before.addRight).toBe(before.cardRight)
  expect(await left('.bg-type-requirement')).toBe(before.title)
  expect(before.tag).toBe(before.title)
  expect(before.avatar).toBe(before.title)
  expect(before.keyBaseline).toBe(before.priorityBaseline)
  await first.hover()
  expect(await left('[role=checkbox] > span')).toBe(before.title)
  expect(await geometry()).toEqual(before)
}

async function keyboard(page: Page, book: string) {
  const column = await open(page, book)
  await column.focus()
  await active(column, /^WEB-1\b/)
  await page.keyboard.press('ArrowDown')
  await active(column, /^WEB-2\b/)
  await page.keyboard.press('ArrowUp')
  await active(column, /^WEB-1\b/)
  await page.keyboard.press('PageDown')
  await active(column, /^WEB-5\b/)
  await page.keyboard.press('PageUp')
  await active(column, /^WEB-1\b/)
  await page.keyboard.press('End')
  await active(column, /^WEB-4000\b/)
  await page.keyboard.press('Home')
  await active(column, /^WEB-1\b/)
  await page.keyboard.press('Enter')
  await expect(page.getByText('Opened WEB-1', { exact: true })).toBeVisible()
  await page.keyboard.press('Shift+Tab')
  await expect(button(page, 'Add an item to In progress')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(button(page, 'Collapse In progress')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(page, 'Add an item to In progress')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.locator('output').filter({ hasText: 'Add an item to In progress' }),
  ).toBeVisible()
}

async function columns(page: Page, book: string) {
  const column = await open(page, book)
  await column.focus()
  await page.keyboard.press('ArrowRight')
  await active(page.getByRole('listbox', { name: 'Planned 7' }), /^WEB-4001\b/)
  await page.keyboard.press('ArrowRight')
  await active(
    page.getByRole('listbox', { name: 'In review 6 items, 2 over the limit' }),
    /^WEB-4008\b/,
  )
  await page.keyboard.press('ArrowRight')
  await expect(button(page, 'Collapse Blocked 0')).toBeFocused()
  await expect(page.getByText('No items')).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(button(page, 'Expand Done 23')).toBeFocused()
  await page.keyboard.press('Enter')
  const done = page.getByRole('listbox', { name: 'Done 23' })
  await active(done, /^WEB-4014\b/)
  await page.keyboard.press('Control+End')
  await active(done, /^WEB-4036\b/)
  await page.keyboard.press('Control+Home')
  await active(column, /^WEB-1\b/)
  await button(page, 'Collapse In progress').click()
  const expand = button(page, 'Expand In progress 4,000')
  await expect(expand).toBeFocused()
  await expand.click()
  await active(column, /^WEB-1\b/)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await active(column, /^WEB-1\b/)
}

async function selection(page: Page, book: string) {
  const column = await open(page, book)
  const selected = column.getByRole('option', { selected: true })
  await column.focus()
  await page.keyboard.press('Space')
  await expect(selected).toHaveCount(1)
  await page.keyboard.press('Space')
  await expect(selected).toHaveCount(0)
  await page.keyboard.press('Shift+ArrowDown')
  await expect(selected).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(selected).toHaveCount(0)
  await page.keyboard.press('Shift+ArrowUp')
  await expect(selected).toHaveCount(2)
  await page.keyboard.press('Control+a')
  const bar = page.getByRole('toolbar')
  await expect(bar).toContainText('All 4,036 selected')
  await page.keyboard.press('End')
  const last = card(page, 4000)
  await expect(last).toBeVisible()
  const barBox = await bar.boundingBox()
  const lastBox = await last.boundingBox()
  if (!barBox || !lastBox) throw Error('Missing selection')
  expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(barBox.y)
  await page.keyboard.press('Tab')
  await expect(bar.locator(':focus')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await active(column, /^WEB-4000\b/)
  await page.keyboard.press('Escape')
  await expect(bar).toBeHidden()
}

async function distant(page: Page, book: string) {
  const first = await open(page, book, 'narrow')
  await first.focus()
  await page.keyboard.press('End')
  await active(first, /^WEB-4000\b/)
  await page.keyboard.press('Control+End')
  await expect(button(page, 'Expand Done 23')).toBeFocused()
  await page.keyboard.press('Enter')
  const done = page.getByRole('listbox', { name: 'Done 23' })
  await active(done, /^WEB-4014\b/)
  await page.keyboard.press('Control+Home')
  await active(first, /^WEB-1\b/)
  await expect(done).toHaveCount(0)
  await page.keyboard.press('Control+End')
  await active(done, /^WEB-4036\b/)
}

async function pointer(page: Page, book: string) {
  const column = await open(page, book)
  const first = card(page, 1)
  await expect(first).toHaveAccessibleName(
    /^WEB-1 Keep saved filters.*board High Labels Web Estimate 2 hours Maya Patel 2 days overdue$/,
  )
  await expect(card(page, 4)).toHaveAccessibleName(/Unassigned/)
  await first.hover()
  await first.locator('[role="checkbox"]').click()
  await expect(column.getByRole('option', { selected: true })).toHaveCount(1)
  await card(page, 3).click({ modifiers: ['Shift'] })
  await expect(column.getByRole('option', { selected: true })).toHaveCount(3)
  await card(page, 2).click({ modifiers: ['Control'] })
  await expect(column.getByRole('option', { selected: true })).toHaveCount(2)
  await card(page, 2).click({ modifiers: ['Meta'] })
  await expect(column.getByRole('option', { selected: true })).toHaveCount(3)
  await card(page, 4001).click({ modifiers: ['Shift'] })
  await expect(page.getByRole('option', { selected: true })).toHaveCount(4)
  await page.keyboard.press('Escape')
  await card(page, 2).click()
  await expect(page.getByText('Opened WEB-2', { exact: true })).toBeVisible()
}

async function tooltip(page: Page, book: string) {
  await open(page, book)
  const title = card(page, 1).getByText(/^Keep saved filters/)
  const full = await title.innerText()
  await title.hover()
  await expect(page.getByRole('tooltip')).toHaveText(full)
  await card(page, 1).getByText('2 hours', { exact: true }).hover()
  await expect(page.getByRole('tooltip')).toHaveText('Estimate 2 hours')
  await page.getByText('6 / 4', { exact: true }).hover()
  await expect(page.getByRole('tooltip')).toHaveText(
    '6 items, 2 over the limit',
  )
}

async function reading(
  page: Page,
  list: Locator,
  key: string,
  settleScroll: (list: Locator) => Promise<void>,
) {
  await list.hover()
  await page.mouse.wheel(0, 210)
  await expect
    .poll(() => list.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
  await settleScroll(list)
  await expect(card(page, 1)).not.toBeInViewport()
  await expect(card(page, 2)).toBeInViewport()
  const observation = await list.evaluateHandle((column, cardKey) => {
    // Virtual slots keep their nodes when a different card takes the same index.
    function top() {
      if (!column.isConnected) throw Error('Column detached')
      const item = Array.from(column.querySelectorAll('[role=option]')).find(
        (option) =>
          option.querySelector('[data-board-card] > :first-child > .truncate')
            ?.textContent === cardKey,
      )
      return item?.getBoundingClientRect().top
    }
    const before = top()
    if (before === undefined) throw Error('Missing card')
    const positions = new Set<number | undefined>()
    let frame: number
    function sample() {
      positions.add(top())
      frame = requestAnimationFrame(sample)
    }
    sample()
    return () => {
      cancelAnimationFrame(frame)
      positions.add(top())
      return { before, positions: Array.from(positions) }
    }
  }, key)
  return async (updated: Locator) => {
    await settleScroll(updated)
    const { before, positions } = await observation.evaluate((finish) =>
      finish(),
    )
    expect(positions).toEqual([before])
  }
}

async function insert(
  page: Page,
  book: string,
  settleScroll: (list: Locator) => Promise<void>,
) {
  const list = await open(page, book)
  await list.focus()
  await active(list, /^WEB-1\b/)
  const check = await reading(page, list, 'WEB-2', settleScroll)
  // Deliver the insertion while focus stays on the list.
  await button(page, 'Add an item to In progress').dispatchEvent('click')
  const updated = page.getByRole('listbox', { name: 'In progress 4,001' })
  await expect(updated).toBeFocused()
  await expect(card(page, 4037)).toBeVisible()
  await expect(card(page, 1)).toHaveAttribute('aria-posinset', '2')
  const height = (index: number) =>
    card(page, index).evaluate((el) => el.getBoundingClientRect().height)
  expect(await height(4037)).toBeGreaterThan(await height(1))
  await check(updated)
  await page.keyboard.press('ArrowDown')
  await active(updated, /^WEB-2\b/)
}

async function prepend(
  page: Page,
  book: string,
  settleScroll: (list: Locator) => Promise<void>,
) {
  const list = await open(page, book)
  const start = await card(page, 1).evaluate(
    (el) => el.getBoundingClientRect().top,
  )
  await list.focus()
  await button(page, 'Add an item to In progress').dispatchEvent('click')
  const updated = page.getByRole('listbox', { name: 'In progress 4,001' })
  await expect(updated).toBeFocused()
  await expect(card(page, 4037)).toBeVisible()
  await settleScroll(updated)
  expect(await updated.evaluate((el) => el.scrollTop)).toBe(0)
  expect(
    await card(page, 4037).evaluate((el) => el.getBoundingClientRect().top),
  ).toBe(start)
}

async function remove(
  page: Page,
  book: string,
  settleScroll: (list: Locator) => Promise<void>,
) {
  const list = await open(page, book)
  await card(page, 2).click({ modifiers: ['Control'] })
  const check = await reading(page, list, 'WEB-3', settleScroll)
  await button(page, 'Mark done').click()
  const updated = page.getByRole('listbox', { name: 'In progress 3,999' })
  await expect(updated).toBeVisible()
  await expect(card(page, 2)).toHaveCount(0)
  await expect(card(page, 3)).toHaveAttribute('aria-posinset', '2')
  await check(updated)
}

async function paused(page: Page, book: string, story: string) {
  await page.setViewportSize({ width: 480, height: 520 })
  await page.clock.install({ time: new Date('2026-12-10T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-10T01:00:00Z'))
  await openForm(page, book, 'board--' + story)
  const list = firstColumn(page)
  await expect(list).toBeVisible()
  if (story === 'board') {
    await expect(
      list.getByRole('option', { name: 'Loading item' }).first(),
    ).toBeVisible()
    await page.clock.fastForward(420)
    await page.clock.runFor(40)
  }
  await expect(card(page, 1)).toBeVisible()
  return list
}

async function startRange(page: Page, book: string) {
  const list = await paused(page, book, 'narrow')
  await card(page, 1).click({ modifiers: ['Control'] })
  await list.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  const last = card(page, 4000)

  await expect(last).toBeVisible()
  await last.click({ modifiers: ['Shift'] })
  const bar = page.getByRole('toolbar')
  await page.clock.fastForward(310)
  await expect(last.locator('output')).toBeVisible()
  await expect(bar).toContainText('1 selected')
  return { list, last, bar }
}

async function gap(page: Page, book: string) {
  const { last, bar } = await startRange(page, book)
  await page.clock.runFor(110)
  await expect(bar).toContainText('4,000 selected')
  await expect(last.locator('output')).toHaveCount(0)
}

async function cancel(page: Page, book: string) {
  const { list, bar } = await startRange(page, book)
  await page.keyboard.press('Escape')
  await page.clock.fastForward(500)
  await expect(bar).toBeHidden()
  await expect(list.getByRole('option', { selected: true })).toHaveCount(0)
}

async function scroll(
  page: Page,
  book: string,
  settleScroll: (list: Locator) => Promise<void>,
) {
  const list = await open(page, book, 'narrow')
  const original = await list.elementHandle()
  await list.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('listbox', { name: 'Planned 7' })).toBeFocused()
  await list.evaluate((el) => {
    el.scrollTop = 1050
  })
  const target = card(page, 9)
  await expect(target).toBeVisible()
  await settleScroll(list)
  await target.evaluate((el) => {
    const box = el.closest('[role=listbox]')
    if (!box) throw Error('Missing column')
    box.scrollTop +=
      el.getBoundingClientRect().top - box.getBoundingClientRect().top
  })
  await settleScroll(list)
  const top = await list.evaluate((el) => el.scrollTop)
  const y = await target.evaluate((el) => el.getBoundingClientRect().top)
  const scroller = page
    .getByRole('group', { name: 'Work item board' })
    .locator(':scope > [data-aster-scroll]')
  await scroller.evaluate((el) => {
    el.scrollLeft = el.scrollWidth
  })
  await expect(page.getByText('No items')).toBeVisible()
  await expect(list).toHaveCount(0)
  expect(await original.evaluate((el) => el.isConnected)).toBe(false)
  await page.keyboard.press('ArrowLeft')
  await expect(target).toBeVisible()
  await settleScroll(list)
  await expect
    .poll(() => list.evaluate((el) => el.scrollTop))
    .toBeCloseTo(top, 0)
  await expect
    .poll(() => target.evaluate((el) => el.getBoundingClientRect().top))
    .toBeCloseTo(y, 0)
  await active(list, /^WEB-9\b/)
}

async function mounts(page: Page, book: string) {
  const list = await open(page, book)
  const board = page.getByRole('group', { name: 'Work item board' })
  await expect(card(page, 4008)).toBeVisible()
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  const observer = await board.evaluateHandle((el) => {
    const selector = '[role=option]'
    const before = new Set(el.querySelectorAll(selector))
    const added: Element[] = []
    const watch = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (node instanceof Element) {
            if (node.matches(selector)) added.push(node)
            added.push(...node.querySelectorAll(selector))
          }
        }
    })
    watch.observe(el, { childList: true, subtree: true })
    return { watch, before, added, el, selector }
  })
  const count = await list.getByRole('option').count()
  await list.evaluate((el) => {
    el.scrollTop = el.clientHeight
  })
  await expect(card(page, count + 1)).toBeVisible()
  const result = await observer.evaluate(
    ({ watch, before, added, el, selector }) => {
      watch.disconnect()
      const after = Array.from(el.querySelectorAll(selector))
      const first = el.querySelector('[role=listbox]')
      const entering = after.filter((node) => !before.has(node))
      return {
        mounted: added.length,
        entering: entering.length,
        other: added.some((node) => first?.contains(node) !== true),
        retained: after.filter((node) => before.has(node)).length,
      }
    },
  )
  expect(result.retained).toBeGreaterThan(0)
  expect(result.entering).toBeGreaterThan(0)
  expect(result.mounted).toBe(result.entering)
  expect(result.other).toBe(false)
}

async function toolbar(page: Page, book: string) {
  await open(page, book, 'with-toolbar')
  await button(page, 'Group').click()
  await page.getByRole('option', { name: 'Assignee', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('listbox', { name: /^Maya Patel / }),
  ).toBeVisible()
  for (const name of ['Charlotte Montgomery-Sutherland', 'Unassigned']) {
    const column = page.getByRole('listbox', { name: new RegExp('^' + name) })
    await expect(
      column.getByRole('option', { name: new RegExp(name) }).first(),
    ).toBeAttached()
  }
  const search = page.getByRole('searchbox')
  await search.pressSequentially('WEB-4013')
  await search.press('Enter')
  await expect(page.getByRole('option')).toHaveCount(1)
  await expect(card(page, 4013)).toBeVisible()
}

async function loading(page: Page, book: string) {
  await page.clock.install({ time: new Date('2026-12-10T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-10T01:00:00Z'))
  await openForm(page, book, 'board--loading')
  const list = firstColumn(page)
  await expect(list).toBeVisible()
  await expect(
    list.getByRole('option', { name: 'Loading item' }).first(),
  ).toBeVisible()
  const reading = await list.getByRole('option').nth(5).elementHandle()
  const position = () =>
    reading.evaluate((el) => {
      if (!el.isConnected) throw Error('Reading position detached')
      return el.getBoundingClientRect().top
    })
  await list.evaluate((el) => {
    const option = el.querySelectorAll('[role=option]').item(5)
    el.scrollTop =
      option.getBoundingClientRect().top - el.getBoundingClientRect().top + 12
  })
  await page.clock.runFor(80)
  const before = await position()
  await page.clock.runFor(500)
  await expect(card(page, 6)).toBeVisible()
  await expect.poll(position).toBeCloseTo(before, 0)
}

async function boundary(page: Page, book: string) {
  const list = await paused(page, book, 'board')
  const count = await list.getByRole('option', { name: /^WEB-/ }).count()
  expect(count).toBeGreaterThan(1)
  await card(page, count - 1).click()
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await page.clock.runFor(40)
  await active(list, new RegExp('^WEB-' + String(count) + '\\b'))
  await expect(page.getByRole('toolbar')).toContainText('2 selected')
  await expect(card(page, count + 1)).toHaveCount(0)
  await expect(
    list.getByRole('option', { name: 'Loading item' }).last(),
  ).toBeVisible()
  await page.clock.fastForward(420)
  await expect(card(page, count + 1)).toBeVisible()
  await page.keyboard.press('Shift+ArrowDown')
  await active(list, new RegExp('^WEB-' + String(count + 1) + '\\b'))
  await expect(page.getByRole('toolbar')).toContainText('3 selected')
}

export const boardFlows = {
  boundary,
  cancel,
  insert,
  prepend,
  remove,
  gap,
  keyboard,
  distant,
  columns,
  selection,
  pointer,
  tooltip,
  scroll,
  mounts,
  toolbar,
  loading,
}
