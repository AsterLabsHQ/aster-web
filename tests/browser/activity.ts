import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'
import { settled } from './settled'
import { holdReply, reply } from './story-reply'

export const activityPictures = [
  'feed',
  'states',
  'narrow',
  'threads',
  'files',
] as const

const pane = (page: Page) =>
  page.locator('[data-detail-drawer] [data-pane-body]')
const feedList = (page: Page, locale = 'en') =>
  page.getByRole('list', {
    name: locale === 'en' ? 'Activity' : '动态记录',
    exact: true,
  })
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })

async function start(
  page: Page,
  book: string,
  story: 'feed' | 'states' = 'feed',
  theme = 'light',
  density = 'comfortable',
  locale = 'en',
) {
  const root = await openForm(
    page,
    book,
    'activity--' + story,
    theme,
    density,
    locale,
  )
  await expect(feedList(page, locale)).toBeVisible()
  if (story === 'feed') {
    const drawer = page.getByRole('dialog')
    await expect(drawer).toBeVisible()
    await settled(drawer)
  }
  await page.evaluate(() => document.fonts.ready)
  return root
}

async function scrollToEnd(view: Locator) {
  await view.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect(view).not.toHaveAttribute('data-overflow-y-end')
  await expect
    .poll(() =>
      view.evaluate((el) =>
        Math.abs(el.scrollHeight - el.scrollTop - el.clientHeight),
      ),
    )
    .toBeLessThan(1)
}

async function scrollToTop(view: Locator) {
  await view.evaluate((el) => {
    el.scrollTop = 0
  })
  await expect(view).not.toHaveAttribute('data-overflow-y-start')
  await expect.poll(() => view.evaluate((el) => el.scrollTop)).toBe(0)
}

async function fixedTop(target: Locator) {
  const node = await target.elementHandle()
  const before = await node.evaluate((el) =>
    el.isConnected ? el.getBoundingClientRect().top : null,
  )
  expect(before).not.toBeNull()
  return async () => {
    await expect
      .poll(() =>
        node.evaluate(
          (el, start) =>
            el.isConnected && start !== null
              ? Math.abs(el.getBoundingClientRect().top - start)
              : Infinity,
          before,
        ),
      )
      .toBeLessThan(1)
  }
}

export async function activityPicture(
  page: Page,
  book: string,
  state: (typeof activityPictures)[number],
  theme: string,
  density: string,
  locale: string,
  ready?: (scope: Locator) => Promise<void>,
) {
  if (state === 'files') {
    await page.setViewportSize({ width: 580, height: 420 })
    const files = await openForm(
      page,
      book,
      'files--states',
      theme,
      density,
      locale,
    )
    await expect(files.getByRole('listitem')).toHaveCount(4)
    await ready?.(files)
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(0, 0)
    return files
  }
  if (state === 'threads') {
    await page.setViewportSize({ width: 580, height: 700 })
    const threads = await openForm(
      page,
      book,
      'comment-thread--states',
      theme,
      density,
      locale,
    )
    await expect(threads.getByRole('article')).toHaveCount(8)
    await ready?.(threads)
    await page.evaluate(() => document.fonts.ready)
    await page.mouse.move(0, 0)
    return threads
  }
  const width = state === 'narrow' ? 320 : 580
  await page.setViewportSize({
    width,
    height: state === 'feed' ? 760 : 900,
  })
  const root = await start(
    page,
    book,
    state === 'feed' ? 'feed' : 'states',
    theme,
    density,
    locale,
  )
  if (state === 'feed') {
    const header = page.locator('[data-drawer-header]')
    const box = await header.boundingBox()
    if (!box) throw Error('Missing drawer header')
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page.getByRole('dialog')).toHaveCSS('outline-style', 'none')
    await ready?.(root)
    await scrollToEnd(pane(page))
    await page.mouse.move(0, 0)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width)
    return root
  }
  const openGroup = page.getByRole('button', {
    name: locale === 'en' ? /made 2 changes/ : /进行了 2 项变更/,
  })
  await openGroup.click()
  await expect(openGroup).toHaveAttribute('aria-expanded', 'true')
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur()
  })
  await ready?.(root)
  const code = page.getByRole('group').filter({ hasText: 'curl' })
  // The scroll bar adds its space after the first measurement.
  await expect(code).toHaveAttribute('data-has-overflow-x')
  const height = await root.evaluate((el) =>
    Math.ceil(el.getBoundingClientRect().bottom),
  )
  await page.setViewportSize({ width, height })
  await page.mouse.move(0, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  )
  await expect(code).toBeVisible()
  await expect
    .poll(() =>
      code.evaluate((el) => {
        const body = el.closest('[data-activity-body]')
        const url = body?.querySelector('p') ?? null
        return (
          body !== null &&
          url !== null &&
          !el.contains(url) &&
          el.scrollWidth > el.clientWidth &&
          el.tabIndex === 0 &&
          body.scrollWidth <= body.clientWidth
        )
      }),
    )
    .toBe(true)
  return root
}

async function earlier(page: Page, book: string) {
  await holdReply(page)
  await page.setViewportSize({ width: 1280, height: 640 })
  await start(page, book, 'feed')
  const view = pane(page)
  await scrollToTop(view)
  const anchor = page.getByText('The Worker pipeline is ready.', {
    exact: false,
  })
  await expect(anchor).toBeInViewport({ ratio: 1 })
  const check = await fixedTop(anchor)
  const load = button(page, 'Load earlier')
  await load.click()
  await expect(
    page.getByRole('button', { name: 'Loading earlier…', exact: true }),
  ).toHaveAttribute('aria-busy', 'true')
  await reply(page)
  await expect(
    page.getByText('Initial scope: export the active view columns', {
      exact: false,
    }),
  ).toHaveCount(1)
  await expect(load).toHaveCount(0)
  await check()
  await expect
    .poll(() => view.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
}

async function follow(page: Page, book: string) {
  await page.setViewportSize({ width: 1280, height: 640 })
  await start(page, book, 'feed')
  const view = pane(page)
  await scrollToEnd(view)
  await button(page, 'Other comments').click()
  const incoming = page.getByText(
    'Confirmed — hidden columns stay excluded and column widths stay unchanged.',
    { exact: true },
  )
  await expect(incoming).toBeInViewport({ ratio: 1 })
  await expect
    .poll(() =>
      view.evaluate((el) =>
        Math.abs(el.scrollHeight - el.scrollTop - el.clientHeight),
      ),
    )
    .toBeLessThan(1)
  await expect(page.getByRole('button', { name: /^\d+ new$/ })).toHaveCount(0)
}

async function reading(page: Page, book: string) {
  await page.setViewportSize({ width: 1280, height: 640 })
  await start(page, book, 'feed')
  const view = pane(page)
  await scrollToTop(view)
  const anchor = page.getByText('The Worker pipeline is ready.', {
    exact: false,
  })
  await expect(anchor).toBeInViewport({ ratio: 1 })
  const check = await fixedTop(anchor)
  await button(page, 'Other comments').click()
  await expect(
    page.getByText(
      'Confirmed — hidden columns stay excluded and column widths stay unchanged.',
      { exact: true },
    ),
  ).toHaveCount(1)
  await expect(
    page.getByText(
      'Confirmed — hidden columns stay excluded and column widths stay unchanged.',
      { exact: true },
    ),
  ).not.toBeInViewport()
  const status = page.locator('[data-activity-feed] output')
  await expect(status).toHaveText('1 new')
  await check()
  await button(page, 'Other comments').click()
  await expect(
    page.getByText(
      'Release branch v2.4 is cut and staging export checks passed.',
      { exact: true },
    ),
  ).toHaveCount(1)
  await expect(status).toHaveText('2 new')
  await check()
  await scrollToEnd(view)
  await expect(page.getByRole('button', { name: /^\d+ new$/ })).toHaveCount(0)
}

async function jumpNew(page: Page, book: string) {
  await page.setViewportSize({ width: 1280, height: 520 })
  await start(page, book, 'feed')
  const view = pane(page)
  await scrollToTop(view)
  for (let i = 0; i < 3; i += 1) await button(page, 'Other comments').click()
  const jump = button(page, '3 new')
  await expect(jump).toBeVisible()
  await jump.click()
  await expect(
    page.getByText(
      'Confirmed — hidden columns stay excluded and column widths stay unchanged.',
      { exact: true },
    ),
  ).toBeInViewport({ ratio: 1 })
  await expect(jump).toHaveCount(0)
}

async function groupAbove(page: Page, book: string) {
  await page.setViewportSize({ width: 1280, height: 520 })
  await start(page, book, 'feed')
  const view = pane(page)
  await scrollToEnd(view)
  const group = page.getByRole('button', { name: /made 4 changes/ })
  expect(
    await group.evaluate((el) => {
      const box = el.closest('[data-pane-body]')?.getBoundingClientRect()
      return box !== undefined && el.getBoundingClientRect().bottom <= box.top
    }),
  ).toBe(true)
  const visible = page.getByText('Looks solid.', { exact: false })
  await expect(visible).toBeInViewport({ ratio: 1 })
  const check = await fixedTop(visible)
  await group.dispatchEvent('click')
  await expect(group).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText('changed the priority')).toHaveCount(1)
  await check()
  await group.dispatchEvent('click')
  await expect(group).toHaveAttribute('aria-expanded', 'false')
  await check()
}

async function revealLater(page: Page, book: string) {
  await holdReply(page)
  await page.setViewportSize({ width: 1280, height: 560 })
  await start(page, book, 'feed')
  const view = pane(page)
  await scrollToEnd(view)
  await button(page, 'Jump to initial scope').click()
  await scrollToTop(view)
  await button(page, 'Load earlier').click()
  await reply(page)
  const target = page.getByText(
    'Initial scope: export the active view columns',
    { exact: false },
  )
  await expect(target).toBeInViewport({ ratio: 1 })
  const markedColor = await target.evaluate((el) => {
    const article = el.closest('article')
    if (!article) return null
    const probe = document.createElement('span')
    probe.style.color = 'var(--primary)'
    article.append(probe)
    const primary = getComputedStyle(probe).color
    probe.remove()
    return {
      border: getComputedStyle(article).borderTopColor,
      primary,
    }
  })
  expect(markedColor).not.toBeNull()
  expect(markedColor?.border).toBe(markedColor?.primary)

  await button(page, 'Send comment').click()
  const own = page.getByText(
    'Verified the final build in Safari and Firefox. Ready to tag.',
    { exact: true },
  )
  await expect(own).toBeInViewport({ ratio: 1 })
  await reply(page)
  const unmarked = await own.evaluate((el) => {
    const article = el.closest('article')
    if (!article) return null
    const probe = document.createElement('span')
    probe.style.color = 'var(--border-subtle)'
    article.append(probe)
    const subtle = getComputedStyle(probe).color
    probe.remove()
    return {
      border: getComputedStyle(article).borderTopColor,
      subtle,
    }
  })
  expect(unmarked?.border).toBe(unmarked?.subtle)
}

async function retryFailed(page: Page, book: string) {
  await holdReply(page)
  await page.setViewportSize({ width: 1280, height: 640 })
  await start(page, book, 'feed')
  await scrollToEnd(pane(page))
  await button(page, 'Send refused').click()
  const body = page.getByText(
    'Let us also include filter metadata in the exported filename.',
    { exact: true },
  )
  await expect(body).toBeInViewport({ ratio: 1 })
  const card = page.getByRole('article').filter({ has: body })
  await expect(card.getByRole('status', { name: 'Sending…' })).toBeAttached()
  await expect(
    card.getByRole('button', { name: 'Comment actions' }),
  ).toHaveCount(0)
  await reply(page)
  const alert = card.getByRole('alert')
  await expect(alert).toHaveText('Could not post this comment. Try again.')
  await expect(alert).toBeInViewport({ ratio: 1 })
  await expect(body).toBeVisible()
  const retry = card.getByRole('button', { name: 'Try again', exact: true })
  await expect(retry).toBeInViewport({ ratio: 1 })
  await retry.click()
  await expect(alert).toHaveCount(0)
  await expect(card.getByRole('status', { name: 'Sending…' })).toBeAttached()
  await reply(page)
  await expect(card.getByRole('status', { name: 'Sending…' })).toHaveCount(0)
  await expect(body).toBeVisible()
  await expect(
    card.getByRole('button', { name: 'Comment actions' }),
  ).toHaveCount(1)
}

async function aboveGrows(page: Page, book: string) {
  await page.setViewportSize({ width: 1280, height: 640 })
  await start(page, book, 'feed')
  const view = pane(page)
  await scrollToTop(view)
  const description = page.getByRole('textbox', {
    name: 'Description',
    exact: true,
  })
  await expect(description).toBeInViewport({ ratio: 1 })
  expect(
    await page.locator('[data-activity-feed]').evaluate((el) => {
      const box = el.closest('[data-pane-body]')?.getBoundingClientRect()
      return box !== undefined && el.getBoundingClientRect().top >= box.top
    }),
  ).toBe(true)
  const checkField = await fixedTop(description)
  const beforeHeight = await description.evaluate((el) => el.clientHeight)
  await description.fill(
    'Line 1\nLine 2\nLine 3\nLine 4\nLine 5\nLine 6\nLine 7',
  )
  await expect
    .poll(() => description.evaluate((el) => el.clientHeight))
    .toBeGreaterThan(beforeHeight + 40)
  await checkField()
  expect(await view.evaluate((el) => el.scrollTop)).toBe(0)

  // Now scroll so the start of the feed is above the visible part.
  await view.evaluate((el) => {
    el.scrollTop = 420
  })
  await expect
    .poll(() =>
      page.locator('[data-activity-feed]').evaluate((el) => {
        const box = el.closest('[data-pane-body]')?.getBoundingClientRect()
        return (
          box !== undefined && el.getBoundingClientRect().top < box.top - 40
        )
      }),
    )
    .toBe(true)
  const visible = page.getByText('Tested the downloaded file', {
    exact: false,
  })
  await expect(visible).toBeInViewport({ ratio: 1 })
  const checkVisible = await fixedTop(visible)
  const midHeight = await description.evaluate((el) => el.clientHeight)
  await description.evaluate((el) => {
    if (!(el instanceof HTMLTextAreaElement)) throw Error('Expected textarea')
    const descriptor = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )
    if (descriptor?.set !== undefined) {
      descriptor.set.call(
        el,
        el.value + '\nLine 8\nLine 9\nLine 10\nLine 11\nLine 12',
      )
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
  })
  await expect
    .poll(() => description.evaluate((el) => el.clientHeight))
    .toBeGreaterThan(midHeight + 40)
  await checkVisible()
}

async function groupAtEnd(page: Page, book: string) {
  await page.setViewportSize({ width: 1280, height: 640 })
  await start(page, book, 'feed')
  const view = pane(page)
  await scrollToEnd(view)
  const group = page.getByRole('button', { name: /made 2 changes/ })
  await expect(group).toBeInViewport({ ratio: 1 })
  const check = await fixedTop(group)
  await group.click()
  await expect(group).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText('linked pull request')).toHaveCount(1)
  await check()
  await expect
    .poll(() =>
      view.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight),
    )
    .toBeGreaterThan(10)
  await group.click()
  await expect(group).toHaveAttribute('aria-expanded', 'false')
  await check()
}

async function deleteAndAdd(page: Page, book: string) {
  await page.setViewportSize({ width: 1280, height: 640 })
  await start(page, book, 'feed')
  const view = pane(page)
  await scrollToTop(view)
  const anchor = page.getByText('The Worker pipeline is ready.', {
    exact: false,
  })
  await expect(anchor).toBeInViewport({ ratio: 1 })
  const check = await fixedTop(anchor)
  await expect(page.getByText('marked security checks as')).toHaveCount(1)
  await button(page, 'Delete and add').click()
  await expect(page.getByText('marked security checks as')).toHaveCount(0)
  const incoming = page.getByText(
    'Confirmed — hidden columns stay excluded and column widths stay unchanged.',
    { exact: true },
  )
  await expect(incoming).toHaveCount(1)
  await expect(incoming).not.toBeInViewport()
  const status = page.locator('[data-activity-feed] output')
  await expect(status).toHaveText('1 new')
  await check()
  await button(page, 'Other comments').click()
  await expect(status).toHaveText('2 new')
  await check()
  await button(page, '2 new').click()
  await expect(incoming).toBeInViewport({ ratio: 1 })
  await expect(button(page, '2 new')).toHaveCount(0)
}

async function deleteFocus(page: Page, book: string) {
  await holdReply(page)
  await page.setViewportSize({ width: 1280, height: 640 })
  await start(page, book, 'feed')
  await scrollToEnd(pane(page))
  const firstCard = page
    .getByRole('article')
    .filter({ hasText: 'Looks solid.' })
  const trigger = firstCard.getByRole('button', { name: 'Comment actions' })
  await trigger.focus()
  await expect(trigger).toBeFocused()
  await trigger.press('Enter')
  const del = page.getByRole('menuitem', { name: 'Delete item' })
  await expect(del).toBeVisible()
  await del.press('Enter')
  await expect(trigger).toBeFocused()
  await reply(page)
  await expect(firstCard).toHaveCount(0)
  const list = feedList(page)
  await expect(list).toBeFocused()

  // Moving focus elsewhere before the update arrives leaves focus alone.
  const secondCard = page
    .getByRole('article')
    .filter({ hasText: 'Tested the downloaded file' })
  const secondTrigger = secondCard.getByRole('button', {
    name: 'Comment actions',
  })
  await secondTrigger.focus()
  await secondTrigger.press('Enter')
  await page.getByRole('menuitem', { name: 'Delete item' }).press('Enter')
  const outside = button(page, 'Other comments')
  await outside.focus()
  await expect(outside).toBeFocused()
  await reply(page)
  await expect(secondCard).toHaveCount(0)
  await expect(outside).toBeFocused()
}

export const activityFlows = {
  earlier,
  follow,
  reading,
  jumpNew,
  groupAbove,
  groupAtEnd,
  aboveGrows,
  deleteAndAdd,
  revealLater,
  retryFailed,
  deleteFocus,
}
