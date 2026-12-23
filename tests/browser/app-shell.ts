import { pictureSheet } from './opened-pictures'
import { expect, type Locator, type Page } from '@playwright/test'
import { expectScrim, openForm } from './form-parts'

export const appPictures = ['workspace', 'drawer', 'long', 'states'] as const

const link = (page: Page, name: string | RegExp) =>
  page.getByRole('link', { name, exact: typeof name === 'string' })
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const heading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true })
const sidebar = (page: Page) =>
  page.getByRole('navigation', { name: 'Space navigation' })
const scroll = (page: Page) => sidebar(page).locator('[data-pane-body]')
async function focus(target: Locator) {
  await expect(target).toBeFocused()
  await expect(target).toBeInViewport({ ratio: 1 })
}
async function open(
  page: Page,
  book: string,
  story = 'states',
  width = 1100,
  height = 650,
) {
  await page.setViewportSize({ width, height })
  await openForm(page, book, 'app-shell--' + story)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

export async function appPicture(
  page: Page,
  book: string,
  state: (typeof appPictures)[number],
  theme: string,
  density: string,
  locale: string,
) {
  const narrow = state === 'drawer'
  await page.setViewportSize({
    width: narrow ? 700 : state === 'states' ? 800 : 1440,
    height: state === 'states' ? 520 : state === 'long' ? 620 : 760,
  })
  const scope = await openForm(
    page,
    book,
    'app-shell--' + (narrow ? 'workspace' : state),
    theme,
    density,
    locale,
  )
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  if (narrow) {
    await button(page, locale === 'en' ? 'Open sidebar' : '打开侧边栏').click()
    await expect(page.getByRole('dialog')).toBeVisible()
  }
  return scope
}

export async function shellSheet(page: Page) {
  const pictures: string[] = []
  const sidebar = page.locator('[data-sidebar-dock]')
  const box = await sidebar.boundingBox()
  if (!box) throw Error('Missing sidebar')
  const clip = { x: 0, y: 0, width: box.x + box.width, height: box.height }
  async function capture() {
    pictures.push(
      (await page.screenshot({ clip, animations: 'disabled' })).toString(
        'base64',
      ),
    )
  }
  await capture()
  const sprint = page.locator('a[href="/views/sprint"]')
  await sprint.hover()
  const actions = page.locator('[data-sidebar-menu] button').first()
  await actions.hover()
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await capture()
  await page.mouse.move(0, 0)
  await sprint.focus()
  await page.keyboard.press('Tab')
  await focus(actions)
  await page.locator('a[href="/views/help"]').hover()
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await capture()
  await page.mouse.move(0, 0)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem')).toBeVisible()
  await expect(page.getByRole('menuitem')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('menu')).toHaveCSS('opacity', '1')
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await capture()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  for (const id of ['requirements', 'help']) {
    const target = page.locator('a[href="/views/' + id + '"]')
    await target.focus()
    await focus(target)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await capture()
  }
  return pictureSheet(page, pictures, 3)
}

async function skip(page: Page, book: string) {
  await open(page, book)
  const first = page
    .locator('#storybook-root')
    .locator('a[href],button,input,[tabindex="0"]')
    .first()
  await expect(first).toHaveAccessibleName('Skip to content')
  await first.focus()
  await focus(link(page, 'Skip to content'))
  await page.keyboard.press('Enter')
  await focus(page.getByRole('main'))
}
async function links(page: Page, book: string) {
  await open(page, book)
  const bugs = link(page, /^Bugs/)
  await expect(bugs).toHaveAttribute('href', '/views/bugs')
  const url = page.url()
  for (const [type, button, ctrlKey] of [
    ['click', 0, true],
    ['auxclick', 1, false],
    ['click', 1, false],
    ['click', 0, false],
  ] as const) {
    const prevented = await bugs.evaluate(
      (node, options) => {
        const event = new MouseEvent(options.type, {
          bubbles: true,
          cancelable: true,
          button: options.button,
          ctrlKey: options.ctrlKey,
        })
        if (options.pre) event.preventDefault()
        let stopped = false
        // Observe the app's decision before cancelling the browser's navigation.
        document.addEventListener(
          options.type,
          (e) => {
            stopped = e.defaultPrevented
            e.preventDefault()
          },
          { once: true },
        )
        node.dispatchEvent(event)
        return stopped
      },
      { type, button, ctrlKey, pre: button === 0 && !ctrlKey },
    )
    expect(prevented).toBe(!ctrlKey && button === 0)
    await expect(heading(page, 'Requirements')).toBeVisible()
  }
  await bugs.click()
  await expect(heading(page, 'Bugs')).toBeVisible()
  expect(page.url()).toBe(url)
  await link(page, /^Tasks/).press('Enter')
  await expect(heading(page, 'Tasks')).toBeVisible()
}

async function hold(target: Locator) {
  const node = await target.elementHandle()
  const before = await node.boundingBox()
  expect(before).toBeTruthy()
  return async () => {
    expect(await node.evaluate((element) => element.isConnected)).toBe(true)
    expect(await node.boundingBox()).toEqual(before)
  }
}
async function position(page: Page, book: string) {
  await open(page, book, 'long', 980, 500)
  const list = scroll(page)
  const top = sidebar(page).locator('[data-pane-head]')
  const clear = 'rgba(0, 0, 0, 0)'
  await expect(top).toHaveCSS('border-bottom-color', clear)
  await button(page, 'Pinned views').click()
  await expect(link(page, /Release planning/)).toBeVisible()
  const nav = await hold(sidebar(page))
  const head = await hold(button(page, /Switch space/))
  await link(page, /^Sprint 48\b/).scrollIntoViewIfNeeded()
  const row = link(page, /^Sprint 48\b/)
  await expect(top).not.toHaveCSS('border-bottom-color', clear)
  await expect
    .poll(() =>
      row.evaluate((el) => {
        const parent = el.closest('nav')?.getBoundingClientRect()
        if (!parent) throw Error('Missing sidebar')
        const { left, right } = el.getBoundingClientRect()
        return [left - parent.left, parent.right - right]
      }),
    )
    .toEqual([8, 8])
  const same = await hold(
    row.getByText('Sprint 48', { exact: true }).filter({ visible: true }),
  )
  const y = await list.evaluate((e) => e.scrollTop)
  expect(y).toBeGreaterThan(0)
  await row.click()
  await expect(heading(page, 'Sprint 48')).toBeVisible()
  expect(await list.evaluate((e) => e.scrollTop)).toBe(y)
  await same()
  await head()
  await nav()
  await expect(link(page, 'Help')).toBeInViewport({ ratio: 1 })
  await list.evaluate((el) => {
    el.scrollTop = 0
  })
  await expect(top).toHaveCSS('border-bottom-color', clear)
  await list.hover()
  const thumb = sidebar(page).locator('[data-pane-thumb]')
  await thumb.hover()
  const box = await thumb.boundingBox()
  if (!box) throw Error('Missing scrollbar')
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 2)
  await page.mouse.up()
  await expect
    .poll(() => list.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
  await nav()
}

async function hints(page: Page, book: string) {
  await open(page, book, 'long', 980, 320)
  const tip = page.getByRole('tooltip')
  const long = link(page, /^\S{80,}$/)
  await long.hover()
  await expect(tip).toHaveText(await long.innerText())
  await link(page, 'Sprint 3').hover()
  await expect(tip).toHaveCount(0)
  const home = await hold(link(page, 'Home'))
  const help = await hold(link(page, 'Help'))
  const automate = link(page, 'Automate')
  const text = automate
    .getByText('Automate', { exact: true })
    .filter({ visible: true })
  await automate.focus()
  await focus(automate)
  await expect(tip).toHaveCount(0)
  expect(await text.evaluate((el) => el.clientWidth >= el.scrollWidth)).toBe(
    true,
  )
  await expect
    .poll(() =>
      page
        .locator('[data-app-rail] [data-pane-body]')
        .evaluate((el) => el.scrollTop),
    )
    .toBeGreaterThan(0)
  await home()
  await help()
  await link(page, 'Help').focus()
  await page.addStyleTag({
    content: '[data-app-rail] a {letter-spacing: .2em}',
  })
  await expect
    .poll(() => text.evaluate((el) => el.scrollWidth > el.clientWidth))
    .toBe(true)
  // The hint is on only after the observer has seen the new width.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve()
          })
        })
      }),
  )
  await automate.hover()
  await expect(tip).toHaveText('Automate')
}
async function fold(page: Page, book: string) {
  await open(page, book, 'long')
  const current = link(page, /^This sprint/)
  await expect(current).toBeInViewport({ ratio: 1 })
  const stay = await hold(
    current.getByText('This sprint', { exact: true }).filter({ visible: true }),
  )
  const toggle = button(page, 'Pinned views')
  await toggle.click()
  await expect(link(page, /Release planning/)).toBeVisible()
  await stay()
  await toggle.press('Space')
  await expect(link(page, /Release planning/)).toHaveCount(0)
  await stay()
  const inbox = link(page, /Inbox.*123 unread/)
  await expect(inbox.getByText('99+')).toBeVisible()
  const badge = await hold(
    inbox.getByText('Inbox', { exact: true }).filter({ visible: true }),
  )
  await inbox.click()
  await expect(heading(page, 'Inbox')).toBeVisible()
  await expect(link(page, 'Inbox')).toBeVisible()
  await badge()
}

async function menu(page: Page, book: string) {
  await open(page, book)
  const sprint = link(page, /^This sprint/)
  const trigger = button(page, 'This sprint actions')
  const stay = await hold(
    sprint.getByText('This sprint', { exact: true }).filter({ visible: true }),
  )
  const item = page.getByRole('menuitem', { name: 'Unpin view' })
  await sprint.hover()
  await stay()
  await trigger.click()
  await expect(item).toBeVisible()
  await stay()
  await page.keyboard.press('Escape')
  await sprint.focus()
  await page.keyboard.press('Tab')
  await focus(trigger)
  await page.keyboard.press('Enter')
  await expect(item).toBeVisible()
  await stay()
  await item.press('Enter')
  await expect(trigger).toHaveCount(0)
  await expect(sprint).toBeVisible()
}

async function resize(page: Page, book: string) {
  await open(page, book)
  const handle = page.getByRole('separator', { name: 'Resize sidebar' })
  const nav = await sidebar(page).elementHandle()
  const width = () =>
    nav.evaluate((node) => {
      if (!node.isConnected) throw Error('Sidebar was replaced')
      return node.getBoundingClientRect().width
    })
  const before = await width()
  await sidebar(page).getByRole('link').last().press('Tab')
  await focus(handle)
  for (const [key, delta] of [
    ['ArrowRight', 8],
    ['Shift+ArrowLeft', -24],
    ['Shift+ArrowRight', 8],
    ['ArrowLeft', 0],
    ['Home', -24],
    ['End', 96],
    ['Enter', 96],
  ] as const) {
    await page.keyboard.press(key)
    await expect.poll(width).toBe(before + delta)
    await focus(handle)
  }
  await handle.hover()
  await page.mouse.down()
  await page.mouse.move(100, 250)
  await page.mouse.up()
  await expect.poll(width).toBe(before - 24)
  await page.setViewportSize({ width: 800, height: 600 })
  await expect.poll(width).toBe(before - 24)
}

async function drawer(page: Page, book: string) {
  await open(page, book, 'workspace', 700)
  const show = button(page, 'Open sidebar')
  const modal = page.getByRole('dialog', { name: 'Space navigation' })
  await expect(show).toBeVisible()
  await show.press('Enter')
  await expect(modal).toBeVisible()
  await expectScrim(page)
  await page.keyboard.press('Escape')
  await expect(modal).toHaveCount(0)
  await focus(show)
  await show.click()
  await expect(modal).toBeVisible()
  await link(page, /^Bugs/).click()
  await expect(heading(page, 'Bugs')).toBeVisible()
  await expect(modal).toHaveCount(0)
  await show.click()
  await expect(modal).toBeVisible()
  await page.setViewportSize({ width: 720, height: 500 })
  await expect(sidebar(page)).toBeVisible()
  await expect(modal).toHaveCount(0)
  await expect(show).toBeHidden()
  await page.setViewportSize({ width: 700, height: 500 })
  await expect(show).toBeVisible()
  await expect(sidebar(page)).toHaveCount(0)
}

async function wide(page: Page, book: string) {
  await open(page, book, 'long', 800, 500)
  const rail = await hold(page.getByRole('navigation', { name: 'Main' }))
  const nav = await hold(sidebar(page))
  const title = await hold(heading(page, 'This sprint'))
  const strip = page.getByRole('grid')
  await expect(strip).toBeVisible()
  await expect
    .poll(() => strip.evaluate((e) => e.scrollWidth))
    .toBeGreaterThanOrEqual(4000)
  await strip.evaluate((e) => {
    e.scrollLeft = e.scrollWidth
  })
  await expect
    .poll(() => strip.evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(3000)
  await rail()
  await nav()
  await title()
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight,
    ),
  ).toBe(true)
  await link(page, 'Bugs').click()
  const short = heading(page, 'Bugs')
  await expect(short).toBeVisible()
  const gap = await short.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el.lastElementChild ?? el)
    const tabs = el.nextElementSibling
    if (!tabs) throw Error('Missing view tabs')
    return (
      tabs.getBoundingClientRect().left - range.getBoundingClientRect().right
    )
  })
  expect(gap).toBeCloseTo(12, 0)
}

async function switcher(page: Page, book: string) {
  await open(page, book)
  const trigger = button(page, /Switch space/)
  await trigger.click()
  const menu = page.getByRole('menu', { name: 'Switch space' })
  await expect(menu).toBeVisible()
  await expect
    .poll(async () => (await menu.boundingBox())?.width)
    .toBe((await trigger.boundingBox())?.width)
  await expect(
    menu.getByRole('menuitemradio', { name: 'Product design' }),
  ).toBeChecked()
  await menu.getByRole('menuitemradio', { name: 'Design systems' }).click()
  await expect(trigger).toContainText('Design systems')
}
async function pressure(page: Page, book: string) {
  await open(page, book, 'long', 720, 500)
  await page.getByRole('separator', { name: 'Resize sidebar' }).press('End')
  const longName = link(page, /^\S{80,}$/)
  await longName.click()
  const title = page.getByRole('heading', { level: 1, name: /^\S{80,}$/ })
  await expect(title).toBeVisible()
  await expect
    .poll(() => title.evaluate((node) => node.getBoundingClientRect().width))
    .toBeCloseTo(96, 1)
  const action = button(page, 'Save view').last()
  await expect(action).toBeInViewport({ ratio: 1 })
  const stay = await hold(action)
  const tabs = page.locator('[data-header-tabs]')
  await expect
    .poll(() => tabs.evaluate((node) => node.scrollWidth > node.clientWidth))
    .toBe(true)
  await page
    .getByRole('tab', { name: 'Table', exact: true })
    .press('ArrowRight')
  await focus(page.getByRole('tab', { name: 'By status' }))
  await stay()
}

async function title(page: Page, book: string) {
  await open(page, book, 'long', 800)
  const linkToView = link(page, /^\S{80,}$/)
  const name = await linkToView.innerText()
  await linkToView.click()
  const text = heading(page, name)
    .getByText(name, { exact: true })
    .filter({ visible: true })
  const table = page.getByRole('tab', { name: 'Table', exact: true })
  await expect(text).toHaveAttribute('tabindex', '0')
  await table.press('Shift+Tab')
  await focus(text)
  await expect(page.getByRole('tooltip')).toHaveText(name)
  await page.setViewportSize({ width: 2600, height: 650 })
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await focus(text)
  await page.keyboard.press('Tab')
  await focus(table)
  await page.keyboard.press('Shift+Tab')
  await expect(text).not.toBeFocused()
}

export const appFlows = {
  title,
  pressure,
  hints,
  links,
  skip,
  position,
  menu,
  resize,
  drawer,
  wide,
  fold,
  switcher,
}
