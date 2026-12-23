import { holdReply, reply } from './story-reply'
import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'

export const agentPictures = [
  'running',
  'waiting',
  'states',
  'plan',
  'log',
  'narrow',
] as const
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const log = (page: Page) =>
  page.getByRole('region', { name: 'Log', exact: true })
const advance = (page: Page) => button(page, 'Next event').click()

async function start(
  page: Page,
  book: string,
  story = 'live',
  events = 0,
  theme = 'light',
  density = 'comfortable',
  locale = 'en',
) {
  const root = await openForm(
    page,
    book,
    'agent-run--' + story,
    theme,
    density,
    locale,
  )
  await expect(root.getByRole('heading').first()).toBeVisible()
  const next = button(page, locale === 'en' ? 'Next event' : '下一事件')
  for (let i = 0; i < events; i++) await next.click()
  await page.evaluate(() => document.fonts.ready)
  return root
}
export async function agentPicture(
  page: Page,
  book: string,
  state: (typeof agentPictures)[number],
  theme: string,
  density: string,
  locale: string,
  ready?: (scope: Locator) => Promise<void>,
) {
  const width = state === 'narrow' ? 320 : 560
  await page.setViewportSize({ width, height: 720 })
  const story =
    state === 'plan'
      ? 'long-plan'
      : state === 'log' || state === 'states'
        ? state
        : 'live'
  const root = await start(
    page,
    book,
    story,
    story === 'live' ? (state === 'waiting' ? 4 : 3) : 0,
    theme,
    density,
    locale,
  )
  if (state === 'waiting') await expect(page.getByRole('textbox')).toBeVisible()
  await ready?.(root)
  if (state === 'log') await expect(page.getByText(/WEB-220/)).toBeInViewport()
  const cards = root.locator('section[aria-labelledby]')
  const height = await cards
    .last()
    .evaluate((el) => Math.ceil(el.getBoundingClientRect().bottom))
  await page.setViewportSize({ width, height })
  await page.mouse.move(0, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  )
  return root
}

async function focused(control: Locator) {
  await expect(control).toBeFocused()
  await expect(control).toBeInViewport({ ratio: 1 })
}

async function freeze(page: Page, book: string, events: number) {
  await holdReply(page)
  await start(page, book, 'live', events)
}
async function answer(page: Page, book: string) {
  await freeze(page, book, 4)
  const input = page.getByRole('textbox', { name: 'Your answer' })
  await expect(input).toHaveAccessibleDescription('Ctrl+Enter to send')
  await expect(page.getByText('Ctrl+Enter to send')).toBeVisible()
  await input.fill('  ')
  await expect(button(page, 'Send answer')).toBeDisabled()
  await input.fill('Include the beta')
  await input.press('Control+Enter')
  await expect(input).not.toBeEditable()
  await input.press('Control+Enter')
  await expect(page.getByText('1 request sent')).toBeVisible()
  await reply(page)
  await expect(input).toHaveAccessibleDescription(
    'Could not save your answer. Try again. Ctrl+Enter to send',
  )
  await expect(input).toHaveValue('Include the beta')
  await focused(input)
  await button(page, 'Send answer').click()
  await expect(input).not.toBeEditable()
  await reply(page)
  await expect(input).toHaveCount(0)
  await focused(page.getByRole('heading', { name: 'Release agent' }))
  await expect(page.getByText('2 requests sent')).toBeVisible()
}

async function pause(page: Page, book: string) {
  await freeze(page, book, 3)
  const action = button(page, 'Pause')
  const original = await action.elementHandle()
  await action.click()
  await page.keyboard.press('Enter')
  await expect(page.getByText('1 request sent')).toBeVisible()
  await reply(page)
  await focused(button(page, 'Resume'))
  await page.keyboard.press('Enter')
  await expect(page.getByText('2 requests sent')).toBeVisible()
  await reply(page)
  await focused(action)
  expect(
    await original.evaluate(
      (el) => el.isConnected && el === document.activeElement,
    ),
  ).toBe(true)
  await expect(page.getByText('2 requests sent')).toBeVisible()
}

async function composition(page: Page, book: string) {
  await start(page, book, 'live', 4)
  const input = page.getByRole('textbox')
  await input.fill('日历')
  await input.dispatchEvent('compositionstart')
  await input.press('Control+Enter')
  await input.press('Escape')
  await input.dispatchEvent('compositionend')
  await input.dispatchEvent('keydown', {
    key: 'Enter',
    ctrlKey: true,
    keyCode: 229,
  })
  await input.dispatchEvent('keydown', {
    key: 'Enter',
    ctrlKey: true,
    isComposing: true,
  })
  await focused(input)
  await expect(button(page, 'Send answer')).toBeEnabled()
  await expect(page.getByText(/request.*sent/)).toHaveCount(0)
}

async function cancel(page: Page, book: string) {
  await freeze(page, book, 0)
  const watching = await page
    .locator('[data-agent-run]')
    .evaluateHandle((panel) => {
      const active = new Set<MutationObserver>()
      window.MutationObserver = class extends MutationObserver {
        override observe(target: Node, options?: MutationObserverInit) {
          if (
            target === panel &&
            options?.childList === true &&
            options.subtree === true
          )
            active.add(this)
          super.observe(target, options)
        }
        override disconnect() {
          active.delete(this)
          super.disconnect()
        }
      }
      return active
    })
  const count = () => watching.evaluate((active) => active.size)
  const trigger = button(page, 'More actions')
  await trigger.focus()
  await focused(trigger)
  await expect.poll(count).toBe(1)
  await trigger.press('Enter')
  const item = page.getByRole('menuitem', { name: 'Cancel run' })
  await focused(item)
  await expect.poll(count).toBe(0)
  await item.press('Enter')
  const dialog = page.getByRole('alertdialog', { name: 'Cancel this run?' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAccessibleDescription(/will be kept/)
  await focused(button(page, 'Keep running'))
  await page.keyboard.press('Tab')
  await focused(button(page, 'Cancel run'))
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await focused(trigger)
  await expect(page.getByText('1 request sent')).toBeVisible()
  await reply(page)
  await focused(page.getByRole('heading', { name: 'Release agent' }))
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible()
  await button(page, 'Run again').click()
  await expect(page.getByText('2 requests sent')).toBeVisible()
  await reply(page)
  await expect(page.getByText('Queued', { exact: true })).toBeVisible()
}

async function announce(page: Page, book: string) {
  await start(page, book)
  const status = page.getByRole('status')
  await expect(status).toHaveText('Queued')
  const updates = await status.evaluateHandle((el) => {
    const changes: string[] = []
    new MutationObserver(() => changes.push(el.textContent)).observe(el, {
      characterData: true,
      childList: true,
      subtree: true,
    })
    return changes
  })
  for (let i = 0; i < 4; i++) await advance(page)
  await expect(status).toHaveText('Waiting for your answer')
  await button(page, 'Log').click()
  await expect(log(page)).toBeVisible()
  await expect(
    log(page).locator('[aria-live], [role=status], [role=log]'),
  ).toHaveCount(0)
  expect(await updates.jsonValue()).toEqual([
    'Starting',
    'Running',
    'Waiting for your answer',
  ])
}

async function fixed(control: Locator) {
  const node = await control.elementHandle()
  const y = () =>
    node.evaluate((el) =>
      el.isConnected ? el.getBoundingClientRect().y : null,
    )
  const top = await y()
  expect(top).not.toBeNull()
  return async () => {
    await expect.poll(y).toBe(top)
  }
}

async function fold(page: Page, book: string) {
  await start(page, book, 'long-plan')
  const toggle = button(page, '8 completed steps')
  await toggle.focus()
  const check = await fixed(toggle)
  const steps = page.getByRole('listitem')
  await expect(steps).toHaveCount(6)
  await expect(steps.first()).toContainText('WEB-129')
  for (const count of [14, 6]) {
    await page.keyboard.press('Enter')
    await expect(steps).toHaveCount(count)
    await focused(toggle)
    await check()
  }
}

async function home(view: Locator) {
  await view.press('Home')
  await expect.poll(() => view.evaluate((el) => el.scrollTop)).toBe(0)
}

async function follow(page: Page, book: string) {
  await start(page, book, 'log')
  const view = log(page)
  const toggle = button(page, 'Log')
  await expect(view).toBeVisible()
  const end = () =>
    expect
      .poll(() =>
        view.evaluate((el) =>
          Math.abs(el.scrollHeight - el.scrollTop - el.clientHeight),
        ),
      )
      .toBeLessThan(1)
  await end()
  await advance(page)
  await expect(page.getByText(/WEB-221/)).toBeInViewport()
  await end()
  await toggle.focus()
  await page.keyboard.press('Tab')
  await focused(view)
  await home(view)
  const first = page.getByText(/WEB-21"/)
  await expect(first).toBeInViewport({ ratio: 1 })
  const check = await fixed(first)
  await advance(page)
  await expect(page.getByText(/WEB-222/)).toHaveCount(1)
  await expect(page.getByText(/WEB-222/)).not.toBeInViewport()
  await check()
  await button(page, 'Latest').click()
  await focused(view)
  await end()
  await toggle.click()
  await focused(toggle)
  await expect(view).toHaveCount(0)
  await toggle.click()
  await end()
}

async function earlier(page: Page, book: string) {
  await start(page, book, 'log')
  const view = log(page)
  await home(view)
  const first = page.getByText(/WEB-21"/)
  await expect(first).toBeInViewport({ ratio: 1 })
  const check = await fixed(first)
  await button(page, 'Load earlier').click()
  await expect(page.getByText(/WEB-1"/)).toHaveCount(1)
  await focused(view)
  await check()
  await advance(page)
  await check()
}

async function childQuestion(page: Page, book: string) {
  await start(page, book, 'updates-from-children')
  const input = page.getByRole('textbox', { name: 'Your answer' })
  await input.fill('Include the beta')
  await input.press('Control+Enter')
  await expect(input).toHaveCount(0)
  await focused(page.getByRole('heading', { name: 'Release agent' }))
}

async function delayedEarlier(page: Page, book: string) {
  await start(page, book, 'updates-from-children')
  await home(log(page))
  const first = page.getByText(/WEB-20/)
  await expect(first).toBeInViewport({ ratio: 1 })
  const check = await fixed(first)
  const earlier = button(page, 'Load earlier')
  await earlier.click()
  await expect(page.getByText(/WEB-10/)).toHaveCount(1)
  await check()
  await advance(page)
  await expect(earlier).toHaveCount(0)
  await check()
  await advance(page)
  await expect(page.getByText(/WEB-50/)).toHaveCount(1)
  await check()
}

async function expand(page: Page, book: string) {
  await page.setViewportSize({ width: 320, height: 640 })
  await start(page, book, 'log')
  const view = log(page)
  await home(view)
  const text = page.getByText(/<b>WEB-25<\/b>/)
  await expect(text).toBeInViewport()
  const lines = () =>
    text.evaluate(
      (el) =>
        (el.parentElement?.clientHeight ?? 0) /
        parseFloat(getComputedStyle(el).lineHeight),
    )
  expect(await lines()).toBeCloseTo(3)
  await button(page, 'Show all').first().click()
  await focused(button(page, 'Show less'))
  expect(await lines()).toBeGreaterThan(3)
  expect(
    await view.evaluate(
      (el) =>
        el.scrollWidth === el.clientWidth && el.querySelector('b') === null,
    ),
  ).toBe(true)
  await button(page, 'Show less').click()
  await expect(button(page, 'Show less')).toHaveCount(0)
  await expect.poll(lines).toBeCloseTo(3)
}

async function lastStep(page: Page, book: string) {
  await freeze(page, book, 4)
  const input = page.getByRole('textbox')
  await input.fill('Include the beta')
  for (let attempt = 0; attempt < 2; attempt++) {
    await input.press('Control+Enter')
    await expect(input).not.toBeEditable()
    await reply(page)
    if (attempt === 0) await expect(input).toBeEditable()
  }
  await expect(input).toHaveCount(0)
}

async function complete(page: Page, book: string) {
  await lastStep(page, book)
  const action = button(page, 'Pause')
  await action.focus()
  await focused(action)
  await button(page, 'Next event').dispatchEvent('click')
  await expect(action).toHaveCount(0)
  await focused(page.getByRole('heading', { name: 'Release agent' }))
}

async function outside(page: Page, book: string) {
  await lastStep(page, book)
  await button(page, 'Pause').focus()
  const next = button(page, 'Next event')
  await next.focus()
  await focused(next)
  await next.dispatchEvent('click')
  await focused(button(page, 'Run again'))
}

async function observer(page: Page, book: string) {
  await start(page, book, 'states')
  await expect(
    page.getByText('Waiting for Maya Patel', { exact: true }).first(),
  ).toBeVisible()
  await expect(page.getByText('Question from Release agent')).toBeVisible()
  await expect(page.getByText('Only Maya Patel can answer.')).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveCount(0)
  const origin = await page
    .getByText('Assigned by Maya Patel 3 minutes ago', { exact: true })
    .nth(2)
    .elementHandle()
  const progress = await page
    .getByText('Step 2 of 3', { exact: true })
    .first()
    .elementHandle()
  const dot = await page
    .locator('[data-agent-separator]')
    .first()
    .elementHandle()
  const line = () =>
    origin.evaluate(
      (text, { separator, step }) => {
        const start = text.getBoundingClientRect()
        const mark = separator.getBoundingClientRect()
        return {
          attached:
            text.isConnected && separator.isConnected && step.isConnected,
          joined:
            mark.left >= start.right && mark.y === start.y && mark.width > 0,
          wrapped: step.getBoundingClientRect().y > start.y,
        }
      },
      { separator: dot, step: progress },
    )
  expect(await line()).toEqual({ attached: true, joined: true, wrapped: false })
  await page.setViewportSize({ width: 280, height: 720 })
  await expect
    .poll(line)
    .toEqual({ attached: true, joined: true, wrapped: true })
}

async function growLast(page: Page, book: string) {
  await start(page, book, 'updates-from-children')
  const view = log(page)
  await expect(view).toBeVisible()
  const atEnd = () =>
    expect
      .poll(() =>
        view.evaluate((el) =>
          Math.abs(el.scrollHeight - el.scrollTop - el.clientHeight),
        ),
      )
      .toBeLessThan(1)
  await atEnd()
  const grow = button(page, 'Grow last entry')
  await grow.click()
  const expanded = page.getByText(
    /Verified formula columns and CSV quoting across 100k rows\./,
  )
  await expect(expanded).toBeInViewport({ ratio: 1 })
  await atEnd()
  await grow.click()
  await expect(expanded).toBeInViewport({ ratio: 1 })
  await atEnd()
  await expect(button(page, 'Latest')).toHaveCount(0)
}

export const agentFlows = {
  childQuestion,
  delayedEarlier,
  growLast,
  complete,
  outside,
  observer,
  answer,
  pause,
  composition,
  cancel,
  announce,
  fold,
  follow,
  earlier,
  expand,
}
