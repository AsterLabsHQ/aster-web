import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'

export const boardPictures = [
  'board',
  'selection',
  'toolbar',
  'narrow',
  'manual',
  'forbidden',
  'sorted',
  'menu',
  'swimlanes',
  'swimlanes-scrolled',
  'swimlanes-drag',
  'swimlanes-narrow',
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
  // The cards are part of loading the page, which can take seconds.
  await card(page, 1).waitFor()
  return firstColumn(page)
}

export async function active(column: Locator, name: RegExp) {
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
  ready?: (scope: Locator) => Promise<void>,
) {
  if (
    state === 'swimlanes' ||
    state === 'swimlanes-narrow' ||
    state === 'swimlanes-scrolled' ||
    state === 'swimlanes-drag'
  ) {
    const width =
      state === 'swimlanes-narrow'
        ? 480
        : state === 'swimlanes-scrolled'
          ? 850
          : 1312
    await page.setViewportSize({ width, height: 760 })
    const scope = await openForm(
      page,
      book,
      'board--swimlanes',
      theme,
      density,
      locale,
    )
    await expect(card(page, 1)).toBeVisible()
    await expect(card(page, 6)).toBeVisible()
    await page.mouse.move(0, 0)
    if (state === 'swimlanes-scrolled') {
      await laneScroll(page).evaluate((el) => {
        el.scrollTo(280, 92)
      })
      await expect
        .poll(() =>
          laneScroll(page).evaluate((el) => [el.scrollLeft, el.scrollTop]),
        )
        .toEqual([280, 92])
    }
    if (state === 'swimlanes-drag') {
      await page
        .getByRole('button', { name: /Cleo|初夏/, expanded: false })
        .click()
      await expect(card(page, 10)).toBeVisible()
      await beginDrag(page, 1)
      await moveTo(page, 6)
      await expect(
        page.locator('[data-board-lane-actions][data-forbidden]'),
      ).toBeVisible()
      await expect(page.locator('[data-board-drop=line]')).toBeVisible()
      await atStart(page, 6)
    }
    return scope
  }
  const narrow = state === 'narrow'
  await page.setViewportSize({ width: narrow ? 480 : 1312, height: 760 })
  const story = {
    board: 'board',
    selection: 'board',
    toolbar: 'with-toolbar',
    narrow: 'narrow',
    manual: 'moving',
    forbidden: 'moving',
    sorted: 'moving-sorted',
    menu: 'moving',
  }[state]
  const scope = await openForm(
    page,
    book,
    'board--' + story,
    theme,
    density,
    locale,
  )
  await expect(card(page, 1)).toBeVisible()
  if (!narrow)
    await expect(
      page
        .getByRole('listbox')
        .nth(2)
        .getByRole('option', { name: /^WEB-/ })
        .first(),
    ).toBeVisible()
  if (state === 'board') {
    await ready?.(scope)
    await alignment(card(page, 1))
  }
  if (state === 'selection') {
    await card(page, 1).click({ modifiers: ['Control'] })
    await page.keyboard.press('Shift+ArrowDown')
    await expect(page.getByRole('option', { selected: true })).toHaveCount(2)
    await expect(page.getByRole('toolbar')).toBeVisible()
  }
  await page.mouse.move(0, 0)
  if (state === 'menu') {
    await page.getByRole('listbox').first().focus()
    await page.keyboard.press('m')
    await expect(page.getByRole('menu')).toBeVisible()
    await expect(page.getByRole('menuitem').nth(3)).toBeDisabled()
    await expect(page.getByRole('menuitem').nth(1)).toBeFocused()
  }
  if (state === 'manual' || state === 'sorted' || state === 'forbidden') {
    if (state === 'manual') {
      await card(page, 1).click({ modifiers: ['Control'] })
      await page.keyboard.press('Shift+ArrowDown')
    }
    const destination = page
      .locator('[data-board-column]')
      .nth(state === 'forbidden' ? 3 : 1)
    const { x, y, width, height } = await bounds(destination)
    await beginDrag(page, 1)
    await page.mouse.move(x + width * 0.7, y + height * 0.4)
    await expect(page.locator('[data-forbidden]')).toBeVisible()
    await expect(
      page.locator(
        state === 'forbidden'
          ? '[data-board-hint]'
          : state === 'manual'
            ? '[data-board-drop=line]'
            : '[data-board-drop=sorted]',
      ),
    ).toBeVisible()
  }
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
  await active(column, /^WEB-4000\b/)
  await expect
    .poll(async () => {
      const barBox = await bar.boundingBox()
      const lastBox = await last.boundingBox()
      return (
        barBox !== null &&
        lastBox !== null &&
        lastBox.y + lastBox.height <= barBox.y
      )
    })
    .toBe(true)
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

async function pauseBoard(page: Page) {
  await page.clock.install({ time: new Date('2026-12-10T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-10T01:00:00Z'))
}

async function edgeStep(
  page: Page,
  read: () => Promise<number>,
  target: number,
) {
  let value = await read()
  // Slow at the rim of the zone. A board that stands still fails after ten seconds
  // of its own clock.
  for (let i = 0; i < 208 && value <= target; i++) {
    await page.clock.runFor(48)
    value = await read()
  }
  expect(value).toBeGreaterThan(target)
}

async function paused(page: Page, book: string, story: string) {
  await page.setViewportSize(
    story === 'moving'
      ? { width: 1312, height: 720 }
      : { width: 480, height: 520 },
  )
  await pauseBoard(page)
  await openForm(page, book, 'board--' + story)
  const list = firstColumn(page)
  await expect(list).toBeVisible()
  if (story === 'board' || story === 'moving') {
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

async function mounts(
  page: Page,
  book: string,
  settleScroll: (list: Locator) => Promise<void>,
) {
  const list = await open(page, book)
  const board = page.getByRole('group', { name: 'Work item board' })
  await expect(card(page, 4001)).toBeVisible()
  await expect(card(page, 4008)).toBeVisible()
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await settleScroll(list)
  await expect
    .poll(() =>
      board.evaluate(async (el) => {
        const ids = () =>
          Array.from(
            el.querySelectorAll('[role=option]'),
            (node) => node.id,
          ).join(',')
        const before = ids()
        await new Promise<number>((resolve) => {
          requestAnimationFrame(resolve)
        })
        await new Promise<number>((resolve) => {
          requestAnimationFrame(resolve)
        })
        return ids() === before
      }),
    )
    .toBe(true)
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
  const dialog = page.getByRole('dialog', { name: 'Group', exact: true })
  await expect(
    dialog.getByRole('combobox', { name: 'Search fields' }),
  ).toBeFocused()
  await page.getByRole('option', { name: 'Assignee', exact: true }).click()
  await expect(button(page, 'Add group')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Group 1 level')).toBeFocused()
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

async function bounds(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw Error('Missing board part')
  return box
}

const picture = (page: Page) => page.locator('[data-board-picture]')
const surface = (page: Page, n: number) =>
  card(page, n).locator('[data-board-card]')
const list = (page: Page, name: RegExp) => page.getByRole('listbox', { name })
const item = (page: Page, name: string | RegExp) =>
  page.getByRole('menuitem', { name })
const forbidden = 'Only a project lead can block items.'
const refusal = (page: Page) => page.locator('[data-toast]')

async function beginDrag(page: Page, n: number) {
  const box = await bounds(surface(page, n))
  const dx = Math.floor(box.width / 3)
  const dy = Math.floor(box.height / 3)
  const x = Math.round(box.x) + dx
  const y = Math.round(box.y) + dy
  await page.mouse.move(x, y)
  await page.mouse.down()
  return { box, x, y, dx, dy }
}

async function moveTo(page: Page, n: number) {
  const box = await bounds(surface(page, n))
  const x = Math.round(box.x + box.width / 2)
  const y = Math.round(box.y + box.height / 4)
  await page.mouse.move(x, y)
  return { x, y }
}

async function checkLine(page: Page, above: number, below: number) {
  await expect
    .poll(async () => {
      const line = await page.locator('[data-board-drop=line]').boundingBox()
      if (!line) return false
      const a = await bounds(surface(page, above))
      const b = await bounds(surface(page, below))
      return (
        line.y >= a.y + a.height &&
        line.y + line.height <= b.y &&
        Math.abs(line.x - b.x) < 2
      )
    })
    .toBe(true)
}

async function placed(page: Page, n: number, column: RegExp, index: number) {
  const destination = list(page, column)
  await expect(
    destination.getByRole('option').nth(index - 1),
  ).toHaveAccessibleName(new RegExp('^WEB-' + String(n) + '\\b'))
  await expect(page.locator('[data-moving]')).toHaveCount(0)
  await expect(
    destination.getByRole('option').nth(index - 1),
  ).toHaveAccessibleName(new RegExp('^WEB-' + String(n) + '\\b'))
}

async function manual(page: Page, book: string) {
  await open(page, book, 'moving')
  const { x, y } = await beginDrag(page, 1)
  await page.mouse.move(x + 3, y)
  await page.mouse.up()
  await expect(page.getByText('Opened WEB-1', { exact: true })).toBeVisible()
  const origin = await beginDrag(page, 1)
  await page.mouse.move(x + 4, y)
  await expect(picture(page)).toBeVisible()
  const ghost = await picture(page).elementHandle()
  async function follows(x: number, y: number) {
    await expect
      .poll(async () => {
        const box = await ghost.boundingBox()
        return (
          box && [
            Math.round(box.x - x),
            Math.round(box.y - y),
            box.width,
            box.height,
          ]
        )
      })
      .toEqual([-origin.dx, -origin.dy, origin.box.width, origin.box.height])
  }
  await follows(x + 4, y)
  await moveTo(page, 4009)
  const final = await moveTo(page, 4002)
  await follows(final.x, final.y)
  await checkLine(page, 4001, 4002)
  await pauseBoard(page)
  await page.mouse.up()
  await expect(card(page, 1).locator('[data-moving]')).toBeVisible()
  await page.clock.fastForward(420)
  await placed(page, 1, /^Planned /, 2)
}

async function refused(page: Page, book: string) {
  await open(page, book, 'moving')
  await beginDrag(page, 3)
  await moveTo(page, 4009)
  await checkLine(page, 4008, 4009)
  await pauseBoard(page)
  await page.mouse.up()
  await expect(
    list(page, /^In review /).locator('[data-moving]'),
  ).toContainText('WEB-3')
  await page.clock.fastForward(420)
  await expect(refusal(page)).toHaveText(
    /^WEB-3 was not movedAdd a reviewer first\./,
  )
  await placed(page, 3, /^In progress /, 3)
}

async function queued(page: Page, book: string) {
  await paused(page, book, 'moving')
  const review = list(page, /^In review /)
  const pending = review.locator('[data-moving]')
  async function drop(card: number, after: number, before: number) {
    await beginDrag(page, card)
    await moveTo(page, before)
    await page.clock.runFor(32)
    await checkLine(page, after, before)
    await page.mouse.up()
  }
  await drop(1, 4008, 4009)
  await drop(3, 1, 4009)
  await drop(2, 1, 3)
  await expect(pending).toHaveCount(3)
  await expect(pending).toContainText(['WEB-1', 'WEB-2', 'WEB-3'])
  await page.clock.fastForward(420)
  await expect(
    page.getByText('WEB-1 moved to In review', { exact: true }),
  ).toBeAttached()
  await expect(pending).toHaveCount(2)
  await expect(pending).toContainText(['WEB-2', 'WEB-3'])
  await page.clock.fastForward(420)
  await expect(refusal(page)).toHaveText(
    /^WEB-3 was not movedAdd a reviewer first\./,
  )
  await expect(pending).toHaveCount(1)
  await expect(pending).toContainText('WEB-2')
  await expect(
    list(page, /^In progress /)
      .getByRole('option')
      .first(),
  ).toHaveAccessibleName(/^WEB-3\b/)
  await page.clock.fastForward(420)
  await expect(
    page.getByText('WEB-2 moved to In review', { exact: true }),
  ).toBeAttached()
  await placed(page, 1, /^In review /, 2)
  await placed(page, 2, /^In review /, 3)
  await placed(page, 3, /^In progress /, 1)
}

async function samePlace(page: Page, book: string) {
  await paused(page, book, 'moving')
  async function back(before: number) {
    await beginDrag(page, 2)
    await moveTo(page, 4002)
    await checkLine(page, 4001, 4002)
    await moveTo(page, before)
    await page.clock.runFor(32)
    await expect(picture(page)).toBeVisible()
    await expect(page.locator('[data-board-drop]')).toHaveCount(0)
    await page.mouse.up()
    await expect(picture(page)).toHaveCount(0)
    await expect(page.locator('[data-moving]')).toHaveCount(0)
  }
  await back(2)
  await back(3)
  await card(page, 2).click({ modifiers: ['Control'] })
  await card(page, 3).click({ modifiers: ['Shift'] })
  await back(3)
  await back(4)
}

async function sameSorted(page: Page, book: string) {
  await open(page, book, 'moving-sorted')
  await beginDrag(page, 1)
  await moveTo(page, 4001)
  await expect(page.locator('[data-board-drop=sorted]')).toBeVisible()
  await moveTo(page, 11)
  await expect(picture(page)).toBeVisible()
  await expect(page.locator('[data-board-drop],[data-board-hint]')).toHaveCount(
    0,
  )
  await page.mouse.up()
  await expect(picture(page)).toHaveCount(0)
  await expect(page.locator('[data-moving]')).toHaveCount(0)
}

async function blocked(page: Page, book: string) {
  const column = await open(page, book, 'moving')
  await beginDrag(page, 1)
  await moveTo(page, 4002)
  const denied = page.locator('[data-forbidden]')
  await expect(denied).toContainText('Blocked')
  const box = await bounds(denied)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('[data-board-hint]')).toHaveText(forbidden)
  await expect(page.locator('[data-board-drop]')).toHaveCount(0)
  await page.mouse.up()
  await expect(picture(page)).toHaveCount(0)
  await expect(column.getByRole('option').first()).toHaveAccessibleName(
    /^WEB-1\b/,
  )
  await expect(page.locator('[data-moving]')).toHaveCount(0)
}

async function sorted(page: Page, book: string) {
  const column = await open(page, book, 'moving-sorted')
  await column.focus()
  await page.keyboard.press('Alt+ArrowDown')
  await active(column, /^WEB-1\b/)
  await page.keyboard.press('m')
  await expect(item(page, 'Planned')).toBeVisible()
  await expect(item(page, 'Move up')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await beginDrag(page, 1)
  const planned = list(page, /^Planned /)
  const box = await bounds(planned)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('[data-board-hint]')).toHaveText(
    'Sorted by Estimate',
  )
  const outline = await bounds(page.locator('[data-board-drop=sorted]'))
  expect(outline.y).toBeLessThan(box.y)
  expect(outline.x).toBeCloseTo(box.x - 4, 0)
  expect(outline.width).toBeCloseTo(box.width + 8, 0)
  expect(outline.y).toBeGreaterThanOrEqual(0)
  expect(outline.height).toBeGreaterThan(box.height)
  await page.mouse.up()
  await expect(planned.getByRole('option', { name: /^WEB-1\b/ })).toBeVisible()
  await expect(page.locator('[data-moving]')).toHaveCount(0)
  await expect(planned.getByRole('option', { name: /^WEB-1\b/ })).toBeVisible()
}

async function moveMenu(page: Page, book: string) {
  const column = await open(page, book, 'moving')
  await column.focus()
  await page.keyboard.press('m')
  await expect(page.getByRole('menu', { name: 'Move to' })).toBeVisible()
  await expect(item(page, 'Planned')).toBeFocused()
  await expect(item(page, 'In progress')).toBeDisabled()
  await expect(item(page, /Blocked/)).toContainText(forbidden)
  await expect(item(page, /Blocked/)).toBeDisabled()
  await expect(item(page, 'Move up')).toBeDisabled()
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'In review')).toBeFocused()
  await page.keyboard.press('p')
  await expect(item(page, 'Planned')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.getByText('WEB-1 moved to Planned', { exact: true }),
  ).toBeAttached()
  await active(list(page, /^Planned /), /^WEB-1\b/)
  await placed(page, 1, /^Planned /, 1)
}

async function reorder(page: Page, book: string) {
  const column = await open(page, book, 'moving')
  await column.focus()
  await page.keyboard.press('Alt+ArrowDown')
  await placed(page, 1, /^In progress /, 2)
  await active(column, /^WEB-1\b/)
  await page.keyboard.press('Alt+ArrowUp')
  await placed(page, 1, /^In progress /, 1)
  await active(column, /^WEB-1\b/)
  await card(page, 2).click({ button: 'right' })
  await expect(item(page, 'Planned')).toBeVisible()
  await item(page, 'Move down').click()
  await placed(page, 2, /^In progress /, 3)
  await active(column, /^WEB-2\b/)
}

async function many(page: Page, book: string) {
  await open(page, book, 'moving')
  await card(page, 1).click({ modifiers: ['Control'] })
  await card(page, 2).click({ modifiers: ['Shift'] })
  await beginDrag(page, 2)
  await moveTo(page, 4002)
  await expect(page.locator('[data-dragging]')).toHaveCount(2)
  await expect(picture(page).getByText('2', { exact: true })).toBeVisible()
  await page.mouse.up()
  await placed(page, 1, /^Planned /, 2)
  await placed(page, 2, /^Planned /, 3)
  await expect(
    page.getByText('2 work items moved to Planned', { exact: true }),
  ).toBeAttached()
  await beginDrag(page, 3)
  await moveTo(page, 4001)
  await expect(page.locator('[data-dragging]')).toHaveCount(1)
  await page.mouse.up()
  await placed(page, 3, /^Planned /, 1)
  await expect(
    list(page, /^Planned /).getByRole('option', { selected: true }),
  ).toHaveCount(2)
}

async function moveAll(page: Page, book: string) {
  const source = await open(page, book, 'moving')
  await source.focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.press('m')
  const planned = item(page, /^Planned/)
  await expect(planned).toBeEnabled()
  await planned.click()
  const destination = list(page, /^Planned 4,036/)
  await expect(
    page.getByText('4,036 work items moved to Planned', { exact: true }),
  ).toBeAttached()
  await active(destination, /^WEB-1\b/)
  await expect(page.getByRole('listbox')).toHaveCount(1)
  await page.keyboard.press('End')
  await expect(card(page, 4036)).toBeVisible()
  await active(destination, /^WEB-4036\b/)
}

async function moveReading(
  page: Page,
  book: string,
  settleScroll: (list: Locator) => Promise<void>,
) {
  const column = await open(page, book, 'moving')
  await card(page, 1).click({ modifiers: ['Control'] })
  await card(page, 4001).click({ modifiers: ['Control'] })
  const check = await reading(page, column, 'WEB-2', settleScroll)
  await beginDrag(page, 4001)
  await moveTo(page, 4009)
  await page.mouse.up()
  await placed(page, 1, /^In review /, 2)
  await placed(page, 4001, /^In review /, 3)
  await check(list(page, /^In progress 3,999/))
}

async function interrupted(page: Page, book: string) {
  const column = await open(page, book, 'moving')
  const scroller = page
    .getByRole('group', { name: 'Work item board' })
    .locator(':scope > [data-aster-scroll]')
  for (const action of [
    'Escape',
    'blur',
    'lostpointercapture',
    'pointercancel',
  ]) {
    const pointer = await scroller.evaluateHandle((el) => {
      let id: number
      el.addEventListener(
        'pointerdown',
        (event) => {
          if (event instanceof PointerEvent) id = event.pointerId
        },
        { once: true, capture: true },
      )
      return () => id
    })
    await beginDrag(page, 1)
    await moveTo(page, 4002)
    await expect(picture(page)).toBeVisible()
    if (action === 'Escape') await page.keyboard.press('Escape')
    else if (action === 'blur')
      await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    else
      await scroller.dispatchEvent(action, {
        pointerId: await pointer.evaluate((get) => get()),
      })
    await expect(picture(page)).toHaveCount(0)
    await page.mouse.up()
    await expect(page.locator('[data-moving],[data-dragging]')).toHaveCount(0)
    await expect(column.getByRole('option').first()).toHaveAccessibleName(
      /^WEB-1\b/,
    )
  }
}

async function direct(page: Page, book: string) {
  await open(page, book, 'moving')
  // Keep a live pointer so capture and release still run.
  await page.evaluate(() => {
    window.addEventListener(
      'pointerdown',
      (event) => {
        Object.defineProperty(event, 'pointerType', { value: 'pen' })
      },
      { capture: true, once: true },
    )
  })
  const { x, y } = await beginDrag(page, 1)
  await page.mouse.move(x + 3, y)
  await expect(picture(page)).toHaveCount(0)
  await page.mouse.move(x + 4, y)
  await expect(picture(page)).toBeVisible()
  await moveTo(page, 4002)
  await checkLine(page, 4001, 4002)
  await page.mouse.up()
  await placed(page, 1, /^Planned /, 2)
}

export async function boardTouch(page: Page, book: string) {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  const source = await open(page, book, 'moving')
  await expect(card(page, 4002)).toBeVisible()
  await expect(card(page, 4009)).toBeVisible()
  async function touch(
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    point?: { x: number; y: number },
  ) {
    await session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: point ? [point] : [],
    })
  }
  async function point(n: number) {
    const box = await bounds(surface(page, n))
    return {
      x: Math.round(box.x + box.width / 2),
      y: Math.round(box.y + box.height / 4),
    }
  }
  const swipe = await point(2)
  const cancelled = await source.evaluateHandle((el) => {
    let received = false
    el.addEventListener(
      'pointercancel',
      () => {
        received = true
      },
      { once: true },
    )
    return () => received
  })
  await pauseBoard(page)
  await touch('touchStart', swipe)
  for (const distance of [30, 60, 90])
    await touch('touchMove', { x: swipe.x, y: swipe.y - distance })
  await touch('touchEnd')
  await expect
    .poll(() => source.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
  expect(await cancelled.evaluate((read) => read())).toBe(true)
  await expect(picture(page)).toHaveCount(0)
  await expect(page.locator('[data-moving]')).toHaveCount(0)

  const planned = list(page, /^Planned /)
  const start = await point(4002)
  await touch('touchStart', start)
  // A resting finger is never quite still.
  await touch('touchMove', { x: start.x + 3, y: start.y + 3 })
  await page.clock.fastForward(420)
  await expect(picture(page)).toBeVisible()
  await page.clock.resume()
  await touch('touchMove', { x: start.x, y: start.y - 75 })
  await touch('touchMove', await point(4009))
  await checkLine(page, 4008, 4009)
  await expect(page.getByRole('menu')).toHaveCount(0)
  expect(await planned.evaluate((el) => el.scrollTop)).toBe(0)
  await touch('touchEnd')
  await placed(page, 4002, /^In review /, 2)
  await session.detach()
}

async function edge(
  page: Page,
  book: string,
  settleScroll: (list: Locator) => Promise<void>,
) {
  await open(page, book, 'moving')
  await expect(card(page, 4001)).toBeVisible()
  await page.setViewportSize({ width: 580, height: 520 })
  const scroller = page
    .getByRole('group', { name: 'Work item board' })
    .locator(':scope > [data-aster-scroll]')
  const board = await bounds(scroller)
  const planned = list(page, /^Planned /)
  await pauseBoard(page)
  const grab = await beginDrag(page, 1)
  await page.mouse.move(board.x + board.width - 4, board.y + board.height / 2)
  await edgeStep(page, () => scroller.evaluate((el) => el.scrollLeft), 110)
  const plannedBox = await bounds(planned)
  const x = Math.round(
    Math.max(
      board.x + 60,
      Math.min(board.x + board.width - 60, plannedBox.x + plannedBox.width / 2),
    ),
  )
  await page.mouse.move(x, board.y + board.height - 20)
  await edgeStep(page, () => planned.evaluate((el) => el.scrollTop), 100)
  await page.mouse.move(x, board.y + board.height / 2)
  await page.clock.resume()
  await settleScroll(planned)
  const at = await moveTo(page, 4003)
  await checkLine(page, 4002, 4003)
  const ghost = await bounds(picture(page))
  expect(ghost.x + grab.dx).toBeCloseTo(at.x, 0)
  expect(ghost.y + grab.dy).toBeCloseTo(at.y, 0)
  await page.mouse.up()
  await placed(page, 1, /^Planned /, 3)
}

async function regroup(page: Page, book: string) {
  await open(page, book, 'with-toolbar')
  await button(page, 'Group').click()
  await page.getByRole('option', { name: 'Assignee', exact: true }).click()
  await page.keyboard.press('Escape')
  const maya = list(page, /^Maya Patel /)
  await expect(maya).toBeVisible()
  await maya.focus()
  await active(maya, /^WEB-1\b/)
  await page.keyboard.press('m')
  await item(page, 'Unassigned').click()
  const unassigned = list(page, /^Unassigned /)
  await expect(
    unassigned.getByRole('option', { name: /^WEB-1\b.*Unassigned/ }),
  ).toBeVisible()
  await active(unassigned, /^WEB-1\b/)
}

async function changeResult(page: Page, book: string) {
  await open(page, book, 'with-toolbar')
  await beginDrag(page, 1)
  await moveTo(page, 4002)
  await expect(picture(page)).toBeVisible()
  const search = page.getByRole('searchbox')
  await search.pressSequentially('WEB-4013')
  await search.press('Enter')
  await expect(card(page, 4013)).toBeVisible()
  await expect(picture(page)).toHaveCount(0)
  await page.mouse.up()
  await expect(page.getByRole('option')).toHaveCount(1)
  await search.press('Control+a')
  await search.press('Backspace')
  await search.press('Enter')
  await expect(
    firstColumn(page).getByRole('option').first(),
  ).toHaveAccessibleName(/^WEB-1\b/)
}

async function observeRenders(page: Page, includeOptions: boolean) {
  await page.addInitScript((options) => {
    type Fiber = {
      child: Fiber | null
      sibling: Fiber | null
      flags: number
      memoizedProps: {
        card?: unknown
        onPress?: unknown
        index?: number
        lane?: unknown
        focusRef?: unknown
      } | null
    }
    let renders = 0
    let lanes = 0
    const previous = new WeakMap<object, Set<Fiber>>()
    Object.defineProperty(window, '__REACT_DEVTOOLS_GLOBAL_HOOK__', {
      value: {
        supportsFiber: true,
        inject: () => 1,
        onCommitFiberRoot(_: number, root: { current: Fiber }) {
          const before = previous.get(root)
          const after = new Set<Fiber>()
          function visit(node: Fiber | null) {
            if (!node) return
            // A reused subtree can still carry React's PerformedWork flag.
            const card =
              node.memoizedProps?.card !== undefined &&
              (options || node.memoizedProps.index === undefined) &&
              node.memoizedProps.onPress !== undefined
            const lane =
              node.memoizedProps?.lane !== undefined &&
              node.memoizedProps.focusRef !== undefined
            if (card || lane) {
              after.add(node)
              if ((node.flags & 1) !== 0 && before?.has(node) !== true) {
                if (card) renders++
                if (lane) lanes++
              }
            }
            visit(node.child)
            visit(node.sibling)
          }
          visit(root.current)
          previous.set(root, after)
        },
      },
    })
    window.addEventListener('read-card-renders', () => {
      document.documentElement.dataset.cardRenders = String(renders)
      document.documentElement.dataset.laneRenders = String(lanes)
    })
  }, includeOptions)
  return () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event('read-card-renders'))
      return {
        cards: Number(document.documentElement.dataset.cardRenders),
        lanes: Number(document.documentElement.dataset.laneRenders),
      }
    })
}
async function cost(page: Page, book: string) {
  const observe = await observeRenders(page, true)
  const read = async () => (await observe()).cards
  await open(page, book, 'moving')
  await beginDrag(page, 1)
  await moveTo(page, 4002)
  await expect(page.locator('[data-forbidden]')).toBeVisible()
  const before = await read()
  expect(before).toBeGreaterThan(0)
  const ghost = await picture(page).elementHandle()
  const start = await ghost.boundingBox()
  await moveTo(page, 4009)
  await moveTo(page, 4003)
  await checkLine(page, 4002, 4003)
  expect(await ghost.boundingBox()).not.toEqual(start)
  expect(await read()).toBe(before)
  await page.mouse.up()
  await placed(page, 1, /^Planned /, 3)
  expect(await read()).toBeGreaterThan(before)
}

async function arrival(page: Page, book: string) {
  await open(page, book, 'moving')
  await beginDrag(page, 4001)
  await moveTo(page, 2)
  await checkLine(page, 1, 2)
  await button(page, 'Add an item to In progress').dispatchEvent('click')
  await expect(card(page, 4037)).toBeVisible()
  await checkLine(page, 4037, 1)
  await page.mouse.up()
  await placed(page, 4001, /^In progress /, 2)
}

async function expand(page: Page, book: string) {
  await open(page, book, 'moving')
  const strip = await bounds(button(page, 'Expand Done 23'))
  await beginDrag(page, 1)
  await page.mouse.move(strip.x + strip.width / 2, strip.y + strip.height / 2)
  await expect(list(page, /^Done /)).toBeVisible()
  await expect(card(page, 4014)).toBeVisible()
  await moveTo(page, 4014)
  await page.mouse.up()
  await placed(page, 1, /^Done /, 1)
}

const laneScroll = (page: Page) => page.locator('[data-board-swimlanes]')
const longList = (page: Page) => list(page, /^In progress Eve 400$/)
const showMore = (page: Page) => button(page, 'Show 20 more')

async function openLanes(page: Page, book: string, width = 1100) {
  await page.setViewportSize({ width, height: 800 })
  await openForm(page, book, 'board--swimlanes')
  await card(page, 1).waitFor()
  await expect(card(page, 6)).toBeVisible()
  return laneScroll(page)
}

async function laneHeaders(
  page: Page,
  book: string,
  settle: (el: Locator) => Promise<void>,
) {
  const scroll = await openLanes(page, book, 850)
  const snapshot = await scroll.evaluateHandle((el) => {
    function part(selector: string) {
      const found = el.querySelector(selector)
      if (!found) throw Error(selector)
      return found
    }
    const headings = part('[data-board-headings]')
    const actions = part('[data-board-lane-actions]')
    const title = part('[data-board-column]')
    const card = part('[data-board-card]')
    const group = part('[data-board-lane]')
    return () => {
      for (const node of [headings, actions, title, card, group])
        if (!node.isConnected) throw Error('Detached during scroll')
      const a = actions.getBoundingClientRect()
      const t = title.getBoundingClientRect()
      const h = headings.getBoundingClientRect()
      const c = card.getBoundingClientRect()
      return {
        x: a.x,
        y: a.y,
        top: h.top,
        bottom: h.bottom,
        titleX: t.left,
        titleY: t.top,
        cardX: c.left,
        cardY: c.top,
        left: el.scrollLeft,
        offset: el.scrollTop,
        hit: actions.contains(document.elementFromPoint(a.x + 15, a.y + 10)),
      }
    }
  })
  const read = () => snapshot.evaluate((sample) => sample())
  const before = await read()
  await scroll.evaluate((el) => {
    el.scrollBy(148, 58)
  })
  await settle(scroll)
  const after = await read()
  expect(after.offset).toBeGreaterThan(0)
  expect(after.left).toBeGreaterThan(0)
  expect(after.titleY).toBe(before.titleY)
  expect(after.top).toBe(before.top)
  expect(after.x).toBe(before.x)
  expect(after.y).toBe(before.y)
  expect(after.y).toBeGreaterThanOrEqual(after.bottom)
  expect(after.hit).toBe(true)
  expect(after.titleX).toBe(before.titleX - after.left)
  expect(after.cardX).toBe(before.cardX - after.left)
  expect(after.cardY).toBe(before.cardY - after.offset)
}

async function laneAnchor(
  page: Page,
  book: string,
  settle: (el: Locator) => Promise<void>,
) {
  const scroll = await openLanes(page, book)
  const target = card(page, 5)
  await target.evaluate((el) => {
    const root = el.closest('[data-board-swimlanes]')
    const headers = root?.querySelector('[data-board-headings]')
    const lane = el.closest('[data-board-lane]')
    if (!root || !headers || !lane) throw Error('Missing headers')
    root.scrollTop +=
      lane.getBoundingClientRect().top -
      headers.getBoundingClientRect().bottom +
      12
  })
  await settle(scroll)
  const watch = await target.evaluateHandle((el) => {
    function position() {
      if (!el.isConnected) throw Error('Detached reading card')
      return el.getBoundingClientRect().top
    }
    const top = position()
    const positions = new Set<number>()
    let frame: number
    function sample() {
      positions.add(position())
      frame = requestAnimationFrame(sample)
    }
    sample()
    return () => {
      cancelAnimationFrame(frame)
      positions.add(position())
      return { top, positions: Array.from(positions) }
    }
  })
  const before = await scroll.evaluate((el) => el.scrollTop)
  await button(page, 'Add an item to Ava').dispatchEvent('click')
  await expect(
    list(page, /^In progress Ava 2$/).getByRole('option', { name: /^WEB-/ }),
  ).toHaveCount(2)
  await expect
    .poll(() => scroll.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(before)
  await settle(scroll)
  const { top, positions } = await watch.evaluate((finish) => finish())
  expect(positions).toEqual([top])
}

async function laneMore(page: Page, book: string) {
  await openLanes(page, book)
  await expect(card(page, 26)).toBeVisible()
  await expect(longList(page).getByRole('option')).toHaveCount(10)
  await showMore(page).click()
  await expect(longList(page).getByRole('option')).toHaveCount(30)
  await active(longList(page), /^WEB-27\b/)
  await page.keyboard.press('ArrowUp')
  await active(longList(page), /^WEB-26\b/)
}

async function laneKeys(page: Page, book: string) {
  await openLanes(page, book)
  await expect(card(page, 26)).toBeVisible()
  const cell = longList(page)
  await cell.focus()
  await page.keyboard.press('End')
  await active(cell, /^WEB-26\b/)
  await page.keyboard.press('ArrowDown')
  await expect(showMore(page)).toBeFocused()
  await expect(showMore(page)).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Enter')
  await active(cell, /^WEB-27\b/)
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowUp')
  await expect(
    page.getByRole('button', { name: /^Eve /, expanded: true }),
  ).toBeFocused()
  await page.keyboard.press('PageDown')
  await active(cell, /^WEB-17\b/)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowLeft')
  await expect(cell).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  await active(cell, /^WEB-17\b/)
  await expect(cell.getByRole('option')).toHaveCount(30)
}

async function atStart(page: Page, id: number) {
  // The board may still scroll a little under the held card.
  await expect
    .poll(async () => {
      const target = await bounds(surface(page, id))
      const line = await page.locator('[data-board-drop=line]').boundingBox()
      return (
        line !== null &&
        Math.abs(line.x - target.x) < 0.5 &&
        Math.abs(line.y - target.y) < 0.5 &&
        Math.abs(line.width - target.width) < 0.5
      )
    })
    .toBe(true)
}

async function laneMove(page: Page, book: string) {
  await openLanes(page, book)
  await beginDrag(page, 1)
  await moveTo(page, 6)
  await expect(page.locator('[data-board-drop=line]')).toBeVisible()
  await atStart(page, 6)
  await page.mouse.up()
  await placed(page, 1, /^Planned Ben 2$/, 1)
  await expect(card(page, 1)).toHaveAccessibleName(/Ben/)
  await expect(
    page.locator('output').filter({ hasText: /^WEB-1 moved to Planned, Ben$/ }),
  ).toBeAttached()
}

async function laneOnly(page: Page, book: string) {
  await openLanes(page, book)
  await beginDrag(page, 1)
  await moveTo(page, 5)
  await atStart(page, 5)
  await page.mouse.up()
  await placed(page, 1, /^In progress Ben 2$/, 1)
  await expect(card(page, 1)).toHaveAccessibleName(/Ben/)
  await expect(
    page.locator('output').filter({ hasText: /^WEB-1 moved to Ben$/ }),
  ).toBeAttached()
}

async function laneEmpty(page: Page, book: string) {
  await openLanes(page, book)
  await page.getByRole('button', { name: /^Cleo /, expanded: false }).click()
  await expect(card(page, 10)).toBeVisible()
  const cleo = page.getByRole('group', { name: /^Cleo / })
  const review = list(page, /^In review Cleo /)
  const cell = cleo.locator('[data-board-cell]').nth(2)
  await expect(review).toHaveCount(0)
  await expect(cell).toBeEmpty()
  const target = await bounds(cell)
  await beginDrag(page, 1)
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
  )
  const line = await bounds(page.locator('[data-board-drop=line]'))
  expect(line.x).toBeCloseTo(target.x, 0)
  expect(line.y).toBeCloseTo(target.y, 0)
  expect(line.width).toBeCloseTo(target.width, 0)
  await page.mouse.up()
  await placed(page, 1, /^In review Cleo 1$/, 1)
  const planned = list(page, /^Planned Cleo /)
  await planned.focus()
  await active(planned, /^WEB-10\b/)
  await page.keyboard.press('ArrowRight')
  await active(review, /^WEB-1\b/)
}

async function laneMenuSelection(page: Page, book: string) {
  await pauseBoard(page)
  await openLanes(page, book)
  await card(page, 1).click({ modifiers: ['Control'] })
  await card(page, 5).click({ modifiers: ['Control'] })
  const bar = page.getByRole('toolbar')
  await expect(bar).toContainText('2 selected')
  await page.keyboard.press('m')
  await item(page, 'In review').click()
  const ava = /^In review Ava 2$/
  const ben = /^In review Ben 2$/
  await expect(list(page, ava).locator('[data-moving]')).toContainText('WEB-1')
  await expect(list(page, ben).locator('[data-moving]')).toContainText('WEB-5')
  // A second request would still be waiting after the first reply.
  await page.clock.fastForward(420)
  await placed(page, 1, ava, 1)
  await placed(page, 5, ben, 1)
  await expect(bar).toContainText('2 selected')
  await expect(
    list(page, ava).getByRole('option', { selected: true }),
  ).toHaveAccessibleName(/^WEB-1\b.*Ava/)
  await expect(
    list(page, ben).getByRole('option', { selected: true }),
  ).toHaveAccessibleName(/^WEB-5\b.*Ben/)
  await active(list(page, ben), /^WEB-5\b/)
}

async function laneEviction(page: Page, book: string) {
  await openLanes(page, book)
  await card(page, 1).click({ modifiers: ['Control'] })
  await page.keyboard.press('Control+End')
  const last = list(page, /^In review Unassigned /)
  await active(last, /^WEB-882\b/)
  await expect(card(page, 1)).toHaveCount(0)
  await page.keyboard.press('Space')
  await page.keyboard.press('m')
  await expect(item(page, 'Planned')).toBeEnabled()
  await pauseBoard(page)
  await item(page, 'Planned').click()
  await active(list(page, /^Planned Unassigned /), /^WEB-882\b/)
  await page.keyboard.press('Control+Home')
  const first = list(page, /^Planned Ava /)
  await expect(first.locator('[data-moving]')).toContainText('WEB-1')
  await active(first, /^WEB-1\b/)
  await page.clock.fastForward(420)
  await placed(page, 1, /^Planned Ava /, 1)
  await expect(
    first.getByRole('option', { selected: true }),
  ).toHaveAccessibleName(/^WEB-1\b/)
  await active(first, /^WEB-1\b/)
  await expect(page.getByRole('toolbar')).toContainText('2 selected')
}

async function laneMenuLimit(page: Page, book: string) {
  await openLanes(page, book)
  await showMore(page).click()
  await active(longList(page), /^WEB-27\b/)
  await card(page, 17).click({ modifiers: ['Control'] })
  await card(page, 27).click({ modifiers: ['Shift'] })
  await expect(page.getByRole('toolbar')).toContainText('11 selected')
  await page.keyboard.press('m')
  await expect(item(page, 'Planned')).toBeFocused()
  await page.keyboard.press('Enter')
  const target = /^Planned Eve 12$/
  await placed(page, 27, target, 11)
  await active(list(page, target), /^WEB-27\b/)
  await expect(
    list(page, target).getByRole('option', { selected: true }),
  ).toHaveCount(11)
}

async function dragAcrossCenter(page: Page, destination: Locator) {
  const from = await bounds(surface(page, 1))
  const to = await bounds(destination)
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2)
  const line = page.locator('[data-board-drop=line]')
  await expect(line).toBeVisible()
  const layers = await line.evaluate((indicator) => {
    const picture = document.querySelector('[data-board-picture]')
    if (
      !(indicator instanceof HTMLElement) ||
      !(picture instanceof HTMLElement)
    )
      throw Error('Missing drag overlays')
    const box = indicator.getBoundingClientRect()
    // Both overlays normally let the pointer through.
    const a = indicator.style.pointerEvents
    const b = picture.style.pointerEvents
    try {
      indicator.style.pointerEvents = 'auto'
      picture.style.pointerEvents = 'auto'
      const stack = document.elementsFromPoint(
        box.x + box.width / 2,
        box.y + box.height / 2,
      )
      return {
        first: stack[0] === indicator,
        overlapping: stack.includes(picture),
      }
    } finally {
      indicator.style.pointerEvents = a
      picture.style.pointerEvents = b
    }
  })
  expect(layers).toEqual({ first: true, overlapping: true })
  await page.mouse.up()
}

async function linePaint(page: Page, book: string) {
  await open(page, book, 'moving')
  await expect(card(page, 4002)).toBeVisible()
  await dragAcrossCenter(page, list(page, /^Planned /))
}

async function laneLinePaint(page: Page, book: string) {
  await openLanes(page, book)
  await dragAcrossCenter(page, list(page, /^Planned Ben /))
}

async function laneOpen(page: Page, book: string) {
  await openLanes(page, book)
  const closed = await bounds(
    page.getByRole('button', { name: /^Cleo /, expanded: false }),
  )
  await beginDrag(page, 1)
  await page.mouse.move(
    closed.x + closed.width / 2,
    closed.y + closed.height / 2,
  )
  await expect(card(page, 10)).toBeVisible()
  await moveTo(page, 10)
  await expect(page.locator('[data-board-drop=line]')).toBeVisible()
  await atStart(page, 10)
  await page.mouse.up()
  await placed(page, 1, /^Planned Cleo 2$/, 1)
}

async function laneDenied(page: Page, book: string) {
  await openLanes(page, book)
  await beginDrag(page, 1)
  await moveTo(page, 14)
  const hint = page.locator('[data-board-hint]')
  await expect(hint).toHaveText('This person cannot take new items.')
  await expect(page.locator('[data-board-drop]')).toHaveCount(0)
  const lane = page.getByRole('group', { name: /^Drew / })
  await expect(lane.locator('[data-board-cell][data-forbidden]')).toHaveCount(5)
  await page.mouse.up()
  await expect(picture(page)).toHaveCount(0)
  await expect(page.locator('[data-moving]')).toHaveCount(0)
  await expect(
    list(page, /^In progress Ava 1$/).getByRole('option'),
  ).toHaveAccessibleName(/^WEB-1\b/)
}

async function laneEdge(
  page: Page,
  book: string,
  settle: (el: Locator) => Promise<void>,
) {
  const scroll = await openLanes(page, book, 660)
  const { x, y, width, height } = await bounds(scroll)
  await pauseBoard(page)
  await beginDrag(page, 1)
  await page.mouse.move(x + width - 8, y + height - 8)
  await edgeStep(
    page,
    () => scroll.evaluate((el) => Math.min(el.scrollTop, el.scrollLeft)),
    85,
  )
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.clock.resume()
  await settle(scroll)
  // On a slow machine it can have come so far that the card is not there any more.
  await scroll.evaluate((el) => {
    el.scrollTo(85, 85)
  })
  // Away from the edges, where the board would scroll on under the card.
  await surface(page, 6).evaluate((el) => {
    el.scrollIntoView({ block: 'center', inline: 'center' })
  })
  await settle(scroll)
  await moveTo(page, 6)
  await expect(page.locator('[data-board-drop=line]')).toBeVisible()
  await atStart(page, 6)
  await page.mouse.up()
  await placed(page, 1, /^Planned Ben 2$/, 1)
}

async function laneTail(
  page: Page,
  book: string,
  settle: (el: Locator) => Promise<void>,
) {
  const scroll = await openLanes(page, book)
  await expect(card(page, 26)).toBeVisible()
  await beginDrag(page, 1)
  await moveTo(page, 6)
  await showMore(page).evaluate((el) => {
    el.scrollIntoView({ block: 'center' })
  })
  await settle(scroll)
  const more = await bounds(showMore(page))
  await page.mouse.move(more.x + more.width / 2, more.y + more.height / 2)
  await expect
    .poll(async () => {
      const last = await bounds(surface(page, 26))
      const line = await page.locator('[data-board-drop=line]').boundingBox()
      return (
        line !== null &&
        Math.abs(line.y - (last.y + last.height)) < 0.5 &&
        Math.abs(line.x - last.x) < 0.5
      )
    })
    .toBe(true)
  await page.mouse.up()
  const destination = list(page, /^In progress Eve 401$/)
  await expect(destination).toBeVisible()
  await placed(page, 1, /^In progress Eve 401$/, 11)
  await active(destination, /^WEB-1\b/)
  await page.keyboard.press('ArrowUp')
  await active(destination, /^WEB-26\b/)
}

async function laneGrouping(page: Page, book: string) {
  await open(page, book, 'with-toolbar')
  await button(page, 'Group').click()
  await page.getByRole('option', { name: 'Status', exact: true }).click()
  const fields = page.getByRole('listbox', { name: 'Field', exact: true })
  await expect(fields).toHaveCount(0)
  await button(page, 'Add group').click()
  await page
    .getByRole('dialog', { name: 'Field', exact: true })
    .getByRole('option', { name: 'Assignee', exact: true })
    .click()
  await expect(fields).toHaveCount(0)
  await page.keyboard.press('Escape')
  const lane = page.getByRole('group', { name: /^Leo Park / })
  const tasks = lane.getByRole('listbox', { name: /^In progress Leo Park / })
  await expect(tasks.getByRole('option').first()).toHaveAccessibleName(
    /^WEB-3\b/,
  )
  await expect(tasks.getByRole('option')).toHaveCount(10)
}

async function laneCost(
  page: Page,
  book: string,
  settle: (el: Locator) => Promise<void>,
) {
  const read = await observeRenders(page, false)
  const scroll = await openLanes(page, book)
  await scroll.evaluate((el) => {
    el.scrollTop = 4500
  })
  await expect(
    page.locator('[data-board-lane]').filter({ hasText: 'Member' }).first(),
  ).toBeVisible()
  await settle(scroll)
  await expect(page.getByRole('option', { name: 'Loading item' })).toHaveCount(
    0,
  )
  const before = await read()
  expect(before.lanes).toBeGreaterThan(0)
  expect(before.cards).toBeGreaterThan(0)
  const sample = await scroll.evaluateHandle((el) => {
    const lanes = new Set(el.querySelectorAll('[data-board-lane]'))
    const cards = new Set(el.querySelectorAll('[data-board-card]'))
    el.scrollTop += el.clientHeight / 2
    return () => {
      const rows = Array.from(el.querySelectorAll('[data-board-lane]'))
      const entered = rows.filter((row) => !lanes.has(row))
      const items = Array.from(el.querySelectorAll('[data-board-card]'))
      return {
        retained: rows.length - entered.length,
        lanes: entered.length,
        cards: items.filter((item) => !cards.has(item)).length,
      }
    }
  })
  await expect
    .poll(() => sample.evaluate((count) => count().lanes))
    .toBeGreaterThan(0)
  await settle(scroll)
  await expect(page.getByRole('option', { name: 'Loading item' })).toHaveCount(
    0,
  )
  const expected = await sample.evaluate((count) => count())
  expect(expected.retained).toBeGreaterThan(1)
  expect(expected.cards).toBeGreaterThan(0)
  const after = await read()
  expect(after.lanes - before.lanes).toBe(expected.lanes)
  expect(after.cards - before.cards).toBe(expected.cards)
}

async function laneEnds(page: Page, book: string) {
  await openLanes(page, book, 700)
  const first = list(page, /^In progress Ava /)
  await first.focus()
  await page.keyboard.press('Control+End')
  const last = list(page, /^In review Unassigned /)
  await expect(last).toBeVisible()
  await active(last, /^WEB-882\b/)
  await page.keyboard.press('Control+Home')
  await expect(first).toBeVisible()
  await active(first, /^WEB-1\b/)
}

async function laneCommands(page: Page, book: string) {
  await openLanes(page, book)
  const origin = list(page, /^In progress Ava /)
  await origin.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(button(page, 'Add an item to Ava')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(button(page, 'Add an item to In progress')).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await active(origin, /^WEB-1\b/)
  await page.keyboard.press('m')
  await expect(item(page, 'Planned')).toBeFocused()
  await page.keyboard.press('Enter')
  const target = /^Planned Ava 2$/
  await placed(page, 1, target, 1)
  await active(list(page, target), /^WEB-1\b/)
  await page.keyboard.press('Alt+ArrowDown')
  await placed(page, 1, target, 2)
  await active(list(page, target), /^WEB-1\b/)
}

async function laneSelection(page: Page, book: string) {
  await openLanes(page, book)
  await card(page, 1).click({ modifiers: ['Control'] })
  await card(page, 5).click({ modifiers: ['Shift'] })
  await expect(page.getByRole('option', { selected: true })).toHaveCount(2)
  await page.getByRole('button', { name: /^Ava /, expanded: true }).click()
  await expect(card(page, 1)).toHaveCount(0)
  await page.getByRole('button', { name: /^Ava /, expanded: false }).click()
  await expect(card(page, 1)).toHaveAttribute('aria-selected', 'true')
  await beginDrag(page, 1)
  await moveTo(page, 6)
  await page.mouse.up()
  await placed(page, 1, /^Planned Ben 3$/, 1)
  await placed(page, 5, /^Planned Ben 3$/, 2)
}

async function opened(
  page: Page,
  book: string,
  settleScroll: (list: Locator) => Promise<void>,
) {
  const observe = await observeRenders(page, true)
  const column = await open(page, book, 'opened')
  await card(page, 1).click()
  const next = button(page, 'Next')
  await expect(next).toBeVisible()
  await next.focus()
  await column.evaluate((el) => {
    el.scrollTop = el.scrollHeight / 2
  })
  await expect(card(page, 2)).toHaveCount(0)
  await next.press('Enter')
  await expect(card(page, 2)).toBeInViewport({ ratio: 1 })
  await expect(card(page, 2)).toHaveAttribute('aria-current', 'true')
  await expect(next).toBeFocused()
  await settleScroll(column)
  const before = await observe()
  expect(before.cards).toBeGreaterThan(0)
  await next.press('Enter')
  await expect(card(page, 3)).toHaveAttribute('aria-current', 'true')
  await expect(card(page, 2)).not.toHaveAttribute('aria-current')
  await expect(next).toBeFocused()
  // The counter sees both BoardOption and its Card.
  expect((await observe()).cards - before.cards).toBeLessThanOrEqual(4)
  await button(page, 'Close').click()
  await active(column, /^WEB-3\b/)
  await page.keyboard.press('ArrowDown')
  await active(column, /^WEB-4\b/)
}

async function openedColumns(
  page: Page,
  book: string,
  settleScroll: (list: Locator) => Promise<void>,
) {
  const first = await open(page, book, 'opened')
  await first.press('End')
  await active(first, /^WEB-4000\b/)
  await page.keyboard.press('Enter')
  const next = button(page, 'Next')
  await expect(next).toBeVisible()
  await settleScroll(first)
  const source = await first.elementHandle()
  const offset = await source.evaluate((el) => el.scrollTop)
  expect(offset).toBeGreaterThan(0)
  await next.press('Enter')
  await expect(next).toBeFocused()
  await expect(card(page, 4001)).toHaveAttribute('aria-current', 'true')
  await expect(card(page, 4001)).toBeInViewport({ ratio: 1 })
  expect(await source.evaluate((el) => el.isConnected && el.scrollTop)).toBe(
    offset,
  )
  await button(page, 'Close').click()
  const planned = list(page, /^Planned 7$/)
  await active(planned, /^WEB-4001\b/)
  await page.keyboard.press('ArrowDown')
  await active(planned, /^WEB-4002\b/)
}

async function openedLanes(page: Page, book: string) {
  await open(page, book, 'opened-lanes')
  await card(page, 7).click()
  const next = button(page, 'Next')
  await next.press('Enter')
  const strip = button(page, /^Expand Done /)
  await expect(strip).toHaveAttribute('aria-current', 'true')
  await expect(strip).toBeInViewport()
  await expect(next).toBeFocused()
  await next.press('Enter')
  const lane = page.getByRole('button', { name: /^Cleo /, expanded: false })
  await expect(lane).toHaveAttribute('aria-current', 'true')
  await expect(lane).toBeInViewport({ ratio: 1 })
  await expect(card(page, 9)).toHaveCount(0)
  await expect(strip).not.toHaveAttribute('aria-current')
  await expect(next).toBeFocused()
  await button(page, 'Close').click()
  await expect(lane).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  await active(list(page, /^In progress Cleo /), /^WEB-9\b/)
}

async function openedDrag(page: Page, book: string) {
  const column = await open(page, book, 'opened')
  await card(page, 1).click()
  const next = button(page, 'Next')
  await expect(next).toBeVisible()
  await beginDrag(page, 1)
  await moveTo(page, 2)
  await expect(picture(page)).toBeVisible()
  await next.dispatchEvent('click')
  await next.dispatchEvent('click')
  await expect(card(page, 3)).toHaveAttribute('aria-current', 'true')
  await active(column, /^WEB-1\b/)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await active(column, /^WEB-3\b/)
}

export const boardFlows = {
  opened,
  'opened-columns': openedColumns,
  'opened-lanes': openedLanes,
  'opened-drag': openedDrag,
  linePaint,
  laneLinePaint,
  laneMenuSelection,
  laneMenuLimit,
  laneEviction,
  laneOnly,
  laneEmpty,
  laneEnds,
  laneCommands,
  laneSelection,
  laneHeaders,
  laneAnchor,
  laneMore,
  laneKeys,
  laneMove,
  laneOpen,
  laneDenied,
  laneEdge,
  laneTail,
  laneGrouping,
  laneCost,
  moveAll,
  moveReading,
  direct,
  edge,
  regroup,
  changeResult,
  cost,
  manual,
  refused,
  queued,
  samePlace,
  sameSorted,
  blocked,
  sorted,
  moveMenu,
  reorder,
  many,
  interrupted,
  arrival,
  expand,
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
