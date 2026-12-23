import { expect, type Locator, type Page } from '@playwright/test'
import { checkFonts, pinFonts } from './fonts'
import { openForm } from './form-parts'
import { settled } from './settled'

export const toastPictures = ['tones', 'stack', 'narrow'] as const
type Picture = (typeof toastPictures)[number]

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const region = (page: Page) =>
  page.getByRole('region', { name: 'Notifications' })
const toast = (page: Page, name: string) =>
  region(page).getByRole('dialog', { name, exact: true })
const moved = (page: Page, n: number) =>
  toast(page, 'WEB-' + String(n) + ' moved')
const dismiss = (target: Locator) =>
  target.getByRole('button', { name: 'Dismiss notification' })

async function open(
  page: Page,
  book: string,
  story: string,
  locale = 'en',
  theme = 'light',
  density = 'comfortable',
) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  const scope = await openForm(
    page,
    book,
    'toast--' + story,
    theme,
    density,
    locale,
  )
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  return scope
}

// Only the flows about time let a toast run out. A busy machine must not.
async function openLasting(
  page: Page,
  book: string,
  story: string,
  locale = 'en',
) {
  await page.addInitScript(() => {
    window.setTimeout = new Proxy(window.setTimeout, {
      apply: (start, scope, [run, delay, ...rest]: unknown[]): unknown =>
        Reflect.apply(start, scope, [
          run,
          Number(delay) >= 6000 ? 600000 : delay,
          ...rest,
        ]),
    })
  })
  return openForm(page, book, 'toast--' + story, 'light', 'comfortable', locale)
}

async function showStack(page: Page, zh = false) {
  const next = button(page, zh ? '下一条通知' : 'Next toast')
  for (let i = 0; i < 3; i++) await next.click()
  await expect(page.getByRole('dialog')).toHaveCount(3)
  return next
}

async function focused(target: Locator) {
  await expect(target).toBeFocused()
  await expect(target).toBeInViewport({ ratio: 1 })
}

function narrowTexts(zh: boolean) {
  return {
    title: zh
      ? 'WEB-5 未能移动到等待审核的工作项列表中'
      : 'WEB-5 could not move to Ready for review',
    detail: zh
      ? '请先指定审核人，并解决此工作项的所有未处理评论，然后再将它移动到下一阶段。'
      : 'Assign a reviewer and resolve all open comments before moving this item to the next stage.',
  }
}

async function openNarrow(page: Page, zh: boolean) {
  await button(page, zh ? '长消息' : 'Long message').click()
  const { title } = narrowTexts(zh)
  const card = page.getByRole('dialog', { name: title, exact: true })
  await expect(card).toBeVisible()
  return card
}

async function checkNarrow(page: Page, zh: boolean) {
  const { title, detail } = narrowTexts(zh)
  const card = page.getByRole('dialog', { name: title, exact: true })
  await expect(card).toBeVisible()
  await expect(card).toHaveAccessibleDescription(detail)
  await settled(card)
  await expect(card).toBeInViewport({ ratio: 1 })
  expect(await card.boundingBox()).toMatchObject({ x: 16, width: 288 })
  for (const text of [title, detail]) {
    const label = card.getByText(text, { exact: true })
    await expect(label).not.toHaveAttribute('title')
    expect(
      await label.evaluate(
        (el) =>
          el.clientHeight > parseFloat(getComputedStyle(el).lineHeight) &&
          el.scrollHeight <= el.clientHeight &&
          el.scrollWidth <= el.clientWidth,
      ),
    ).toBe(true)
  }
  await expect(
    card.getByRole('button', {
      name: zh ? '关闭通知' : 'Dismiss notification',
    }),
  ).toBeInViewport({ ratio: 1 })
}

export async function toastPicture(
  page: Page,
  book: string,
  state: Picture,
  theme: string,
  density: string,
  locale: string,
  ready?: (scope: Locator) => Promise<void>,
) {
  const zh = locale === 'zh-CN'
  await page.setViewportSize({
    width: state === 'narrow' ? 320 : 640,
    height: 600,
  })
  const scope = await open(
    page,
    book,
    state === 'stack' ? 'stack' : 'tones',
    locale,
    theme,
    density,
  )
  if (state === 'stack') await showStack(page, zh)
  if (state === 'narrow') await openNarrow(page, zh)
  if (state === 'tones') {
    for (const name of zh
      ? ['成功', '警告', '严重']
      : ['Success', 'Warning', 'Destructive'])
      await button(page, name).click()
    await expect(page.getByRole('alert')).toBeAttached()
    await expect(page.getByRole('dialog')).toHaveCount(2)
    await expect(page.locator('[data-toast]')).toHaveCount(3)
  }
  await page.mouse.move(0, 0)
  await page.clock.runFor(50)
  for (const card of await page.locator('[data-toast]').all())
    await settled(card)
  await ready?.(scope)
  if (state === 'narrow') await checkNarrow(page, zh)
  return scope
}

async function order(page: Page, book: string) {
  await openLasting(page, book, 'stack')
  const next = await showStack(page)
  await next.click()
  await expect(moved(page, 1)).toHaveCount(0)
  await expect(region(page).getByRole('heading')).toHaveText([
    'WEB-4 moved',
    'WEB-3 moved',
    'WEB-2 moved',
  ])
  const surface = await region(page).elementHandle()
  const point = await moved(page, 4).evaluate((el) => {
    const box = el.getBoundingClientRect()
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
  })
  for (const n of [4, 3, 2]) {
    await dismiss(moved(page, n)).click()
    await expect(region(page).getByRole('dialog')).toHaveCount(n - 2)
  }
  await expect(region(page)).toBeHidden()
  expect(
    await surface.evaluate(
      (el, { x, y }) =>
        el.isConnected &&
        el.getBoundingClientRect().height === 0 &&
        !el.contains(document.elementFromPoint(x, y)),
      point,
    ),
  ).toBe(true)
}

async function motion(page: Page, book: string) {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await openLasting(page, book, 'stack')
  await showStack(page)
  for (const n of [1, 2, 3]) await settled(moved(page, n))
  const stack = await region(page).evaluateHandle((el) => {
    const cards = Array.from(el.querySelectorAll('[role="dialog"]'))
    const [latest, middle, oldest] = cards
    if (!latest || !middle || !oldest) throw Error('Incomplete stack')
    const moved = { finished: false }
    oldest.addEventListener('transitionend', (e) => {
      if (
        e.target === oldest &&
        e instanceof TransitionEvent &&
        e.propertyName === 'transform'
      )
        moved.finished = true
    })
    return {
      latest,
      middle,
      oldest,
      moved,
      bottom: latest.getBoundingClientRect().bottom,
      top: oldest.getBoundingClientRect().top,
      destination: middle.getBoundingClientRect().top,
    }
  })
  await dismiss(moved(page, 2)).click()
  await expect.poll(() => stack.evaluate((s) => s.moved.finished)).toBe(true)
  await expect(moved(page, 2)).toHaveCount(0)
  const positions = await stack.evaluate(async (s) => {
    await Promise.all(
      s.oldest.getAnimations().map((animation) => animation.finished),
    )
    return {
      connected: [
        s.latest.isConnected,
        s.middle.isConnected,
        s.oldest.isConnected,
      ],
      start: s.top,
      destination: s.destination,
      end: s.oldest.getBoundingClientRect().top,
      bottom: s.bottom,
      finalBottom: s.latest.getBoundingClientRect().bottom,
      viewport: innerHeight,
    }
  })
  expect(positions.connected).toEqual([true, false, true])
  expect(positions.start).toBeLessThan(positions.destination)
  expect(positions.end).toBe(positions.destination)
  expect(positions.finalBottom).toBe(positions.bottom)
  expect(positions.bottom).toBe(positions.viewport - 16)
}

async function focus(page: Page, book: string) {
  await openLasting(page, book, 'stack')
  const next = button(page, 'Next toast')
  await expect(next).toBeVisible()
  await page.keyboard.press('Tab')
  await focused(next)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(moved(page, 2)).toBeVisible()
  await focused(next)
  await page.keyboard.press('F6')
  await focused(region(page))
  await page.keyboard.press('Shift+Tab')
  await focused(next)
  await page.keyboard.press('F6')
  await page.keyboard.press('Tab')
  for (const n of [2, 1]) {
    await focused(moved(page, n))
    await page.keyboard.press('Escape')
    await expect(moved(page, n)).toHaveCount(0)
  }
  await focused(next)
}

async function undo(page: Page, book: string) {
  await openLasting(page, book, 'undo')
  await button(page, 'Archive').click()
  const action = button(page, 'Undo')
  await expect(action).toBeVisible()
  // Deliver both presses to the same control before its exit can finish.
  await action.evaluate((el) => {
    if (!(el instanceof HTMLButtonElement)) throw Error('Missing action button')
    el.click()
    el.click()
  })
  await expect(action).toHaveCount(0)
  await expect(page.getByText('Restored: 1', { exact: true })).toBeVisible()
}

async function expire(page: Page, target: Locator, remaining: number) {
  await page.clock.fastForward(remaining - 1)
  await expect(target).toBeVisible()
  await page.clock.fastForward(1)
  await page.clock.resume()
  await expect(target).toHaveCount(0)
}

async function hover(page: Page, book: string) {
  await open(page, book, 'tones')
  await button(page, 'Neutral').click()
  const target = toast(page, 'WEB-1 archived')
  await expect(target).toBeVisible()
  await page.clock.runFor(0)
  await page.clock.fastForward(2000)
  await target.hover()
  await page.clock.runFor(0)
  await page.clock.fastForward(12000)
  await expect(target).toBeVisible()
  await page.mouse.move(0, 0)
  await page.clock.runFor(0)
  await expire(page, target, 4000)
}

async function action(page: Page, book: string) {
  await open(page, book, 'undo')
  await button(page, 'Archive').click()
  const target = button(page, 'Undo')
  await expect(target).toBeVisible()
  await page.clock.runFor(0)
  await expire(page, target, 10000)
}

async function destructive(page: Page, book: string) {
  await open(page, book, 'tones')
  await button(page, 'Destructive').press('Enter')
  const title = 'WEB-4 was not moved'
  await expect(page.getByRole('alert')).toContainText(title)
  await page.clock.fastForward(60000)
  await page.clock.runFor(32)
  await page.keyboard.press('F6')
  await page.keyboard.press('Tab')
  const error = page.getByRole('alertdialog', { name: title })
  await focused(error)
  await expect(error).toHaveAccessibleDescription('Add a reviewer first.')
  await dismiss(error).click()
  await page.clock.resume()
  await expect(region(page)).toBeHidden()
}

async function replace(page: Page, book: string) {
  await open(page, book, 'replace')
  await button(page, 'Export').click()
  const first = toast(page, 'Export started')
  await expect(first).toBeVisible()
  await page.clock.runFor(0)
  await page.clock.fastForward(4000)
  await button(page, 'Next toast').click()
  await expect(first).toBeVisible()
  const original = await first.elementHandle()
  await button(page, 'Finish').click()
  const ready = toast(page, 'Export ready')
  await expect(region(page).getByRole('heading')).toHaveText([
    'WEB-1 moved',
    'Export ready',
  ])
  expect(
    await ready.evaluate(
      (el, before) => before.isConnected && el === before,
      original,
    ),
  ).toBe(true)
  await page.clock.runFor(0)
  await expire(page, ready, 6000)
}

async function swipe(page: Page, book: string) {
  await openLasting(page, book, 'stack')
  await button(page, 'Next toast').click()
  const card = moved(page, 1)
  await card.hover()
  const rect = await card.boundingBox()
  if (!rect) throw Error('Missing toast')
  await page.mouse.down()
  await page.mouse.move(rect.x + 10, rect.y + rect.height / 2, { steps: 5 })
  await page.mouse.up()
  await expect(card).toHaveCount(0)
}

async function overlay(page: Page, book: string, kind: 'drawer' | 'dialog') {
  if (kind === 'drawer')
    await page.setViewportSize({ width: 1440, height: 800 })
  await openLasting(page, book, 'overlays')
  await button(page, 'Next toast').click()
  await button(page, 'Next toast').click()
  await button(page, 'Open ' + kind).click()
  const panel = page.getByRole('dialog', {
    name: kind === 'drawer' ? 'Item details' : 'About Aster',
  })
  await expect(panel).toBeVisible()
  await dismiss(moved(page, 2)).click()
  await expect(moved(page, 2)).toHaveCount(0)
  const close = panel.getByRole('button', { name: 'Close', exact: true })
  await close.focus()
  await page.keyboard.press('F6')
  await focused(region(page))
  await page.keyboard.press('Tab')
  await focused(moved(page, 1))
  await page.keyboard.press('Tab')
  await focused(dismiss(moved(page, 1)))
  await page.keyboard.press('Escape')
  await expect(moved(page, 1)).toHaveCount(0)
  await focused(close)
  await page.keyboard.press('Enter')
  await expect(panel).toHaveCount(0)
}

async function narrowFlow(page: Page, book: string, locale: string) {
  await page.setViewportSize({ width: 320, height: 600 })
  const scope = await openLasting(page, book, 'tones', locale)
  const zh = locale === 'zh-CN'
  await openNarrow(page, zh)
  await pinFonts(page)
  await checkFonts(scope, scope)
  await checkNarrow(page, zh)
}

export const toastFlows = {
  order,
  motion,
  focus,
  undo,
  hover,
  action,
  destructive,
  replace,
  swipe,
  'narrow-en': (page: Page, book: string) => narrowFlow(page, book, 'en'),
  'narrow-zh': (page: Page, book: string) => narrowFlow(page, book, 'zh-CN'),
  dialog: (page: Page, book: string) => overlay(page, book, 'dialog'),
  drawer: (page: Page, book: string) => overlay(page, book, 'drawer'),
}
