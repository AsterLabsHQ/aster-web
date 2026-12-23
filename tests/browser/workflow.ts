import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'

export const workflowPictures = ['flow', 'branches', 'cards', 'narrow'] as const

export async function workflowPicture(
  page: Page,
  book: string,
  state: (typeof workflowPictures)[number],
  theme: string,
  density: string,
  locale: string,
  ready?: (scope: Locator) => Promise<void>,
) {
  const width = state === 'narrow' ? 320 : 580
  await page.setViewportSize({ width, height: 720 })
  const scope = await openForm(
    page,
    book,
    'workflow--' + (state === 'narrow' ? 'flow' : state),
    theme,
    density,
    locale,
  )
  await expect(scope.getByRole('heading').first()).toBeVisible()
  await ready?.(scope)
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    width,
  )
  const height = await scope.evaluate((el) =>
    Math.ceil(el.getBoundingClientRect().bottom),
  )
  await page.setViewportSize({ width, height })
  await page.mouse.move(0, 0)
  return scope
}

const tab = (page: Page, name: string) =>
  page.getByRole('tab', { name, exact: true })
const action = (page: Page) =>
  page.getByRole('button', { name: 'Complete node', exact: true })
const viewport = (page: Page) => page.locator('[data-flow-viewport]')

async function open(page: Page, book: string, story = 'flow') {
  await page.setViewportSize({ width: 580, height: 440 })
  await openForm(page, book, 'workflow--' + story)
  await expect(page.getByRole('tablist', { name: 'Workflow' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

async function focused(target: Locator) {
  await expect(target).toBeFocused()
  await expect(target).toBeInViewport({ ratio: 1 })
}

async function selected(page: Page, name: string) {
  const panel = page.getByRole('tabpanel')
  await expect(panel.getByRole('heading', { name, exact: true })).toBeVisible()
  const active = page.getByRole('tab', { selected: true })
  await expect(active).toHaveAccessibleName(new RegExp('^' + name + ' '))
  await expect(panel).toHaveAccessibleName(new RegExp('^' + name + ' '))
  expect(
    await panel.evaluate((el) => {
      const owner = el.ownerDocument.getElementById(
        el.getAttribute('aria-labelledby') ?? '',
      )
      return (
        owner?.getAttribute('aria-selected') === 'true' &&
        owner.getAttribute('aria-controls') === el.id
      )
    }),
  ).toBe(true)
}

async function centered(active: Locator) {
  await expect(active).toBeVisible()
  await expect
    .poll(() =>
      active.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const frame = el
          .closest('[data-flow-viewport]')
          ?.getBoundingClientRect()
        if (!frame) throw Error('Missing workflow viewport')
        return Math.abs((box.left + box.right - frame.left - frame.right) / 2)
      }),
    )
    .toBeLessThan(2)
}

async function scrolling(page: Page, book: string) {
  await open(page, book, 'large')
  const tabs = page.getByRole('tab')
  await expect(tabs).toHaveCount(50)
  const active = tab(page, 'Stage 25 In progress')
  await centered(active)
  await page.keyboard.press('Tab')
  await focused(active)
  await page.keyboard.press('End')
  await focused(tabs.last())
  await page.keyboard.press('ArrowLeft')
  await focused(tabs.nth(48))
  await expect(tabs.nth(47)).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Home')
  await focused(tabs.first())
  await expect(tabs.nth(1)).toBeInViewport({ ratio: 1 })
  await selected(page, 'Stage 25')
  await page.keyboard.press('Enter')
  await selected(page, 'Stage 1')
}

async function isolatedScroll(page: Page, book: string) {
  await open(page, book)
  const release = tab(page, 'Release Pending')
  // Keep the comment in place when the two cards have different heights.
  await page.addStyleTag({
    content: `
      #storybook-root { height: 320px; overflow: auto }
      #storybook-root > [lang] { min-height: 600px }
    `,
  })
  await page.locator('#storybook-root').evaluate((drawer) => {
    const comment = document.createElement('textarea')
    comment.rows = 10
    drawer.append(comment)
    comment.focus()
  })
  const comment = page.getByRole('textbox')
  const measure = await release.evaluateHandle((node) => {
    const drawer = node.closest('#storybook-root')
    const view = node.closest('[data-flow-viewport]')
    if (!drawer || !view) throw Error('Missing workflow containers')
    drawer.scrollTop = 400
    return () => {
      if (!node.isConnected || !view.isConnected || !drawer.isConnected)
        throw Error('Workflow was replaced')
      const box = node.getBoundingClientRect()
      const frame = view.getBoundingClientRect()
      return {
        top: drawer.scrollTop,
        left: view.scrollLeft,
        visible: box.left >= frame.left && box.right <= frame.right,
        above: frame.bottom < drawer.getBoundingClientRect().top,
      }
    }
  })
  const before = await measure.evaluate((read) => read())
  expect(before).toMatchObject({ top: 400, visible: false, above: true })
  await expect(comment).toBeFocused()
  await expect(comment).toBeInViewport()
  await release.evaluate((node: HTMLElement) => {
    node.click()
  })
  await selected(page, 'Release')
  await expect(comment).toBeFocused()
  const after = await measure.evaluate((read) => read())
  expect(after).toMatchObject({ top: before.top, visible: true, above: true })
  expect(after.left).toBeGreaterThan(before.left)
}

async function selection(page: Page, book: string) {
  await open(page, book)
  const design = tab(page, 'Design review In progress')
  await expect(design).toHaveAccessibleDescription('After Design')
  await design.focus()
  await page.keyboard.press('ArrowRight')
  await focused(tab(page, 'Security review In progress'))
  await selected(page, 'Design review')
  await page.keyboard.press('Space')
  await selected(page, 'Security review')
  await design.click()
  await selected(page, 'Design review')
  await design.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  const development = tab(page, 'Development Pending')
  await focused(development)
  await expect(development).toHaveAccessibleDescription(
    /Product review.*Design review.*Security review/,
  )
}

async function completion(page: Page, book: string) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await open(page, book)
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  const button = action(page)
  await button.focus()
  const original = await button.evaluateHandle((el) => el)
  const width = await original.evaluate(
    (el) => el.getBoundingClientRect().width,
  )
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  const pending = page.getByRole('button', { name: 'Completing…' })
  await focused(pending)
  await expect(pending).toBeDisabled()
  expect(
    await original.evaluate(
      (el) =>
        el.isConnected &&
        el === document.activeElement &&
        el.getBoundingClientRect().width,
    ),
  ).toBe(width)
  await selected(page, 'Design review')
  await page.clock.runFor(500)
  await page.keyboard.press('Enter')
  await selected(page, 'Product review')
  await focused(tab(page, 'Product review In progress'))
  await expect(action(page)).toBeEnabled()
  await expect(tab(page, 'Design review Completed')).toBeVisible()
  await expect(page.getByText('1 request sent', { exact: true })).toBeVisible()
}

async function unavailable(page: Page, book: string) {
  await open(page, book)
  await tab(page, 'Security review In progress').click()
  const button = action(page)
  await expect(button).toBeDisabled()
  await expect(button).toHaveAccessibleDescription('Add a reviewer first.')
  await button.hover()
  await expect(page.getByRole('tooltip')).toHaveText('Add a reviewer first.')
  await button.click({ force: true })
  await button.focus()
  await focused(button)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await focused(button)
  await selected(page, 'Security review')
  await expect(page.getByText(/requests? sent/)).toHaveCount(0)
}

async function refusal(page: Page, book: string) {
  await open(page, book)
  await tab(page, 'Product review In progress').click()
  await action(page).click()
  await expect(page.getByRole('alert')).toContainText(
    'Product review could not be completed',
  )
  await expect(
    page
      .getByRole('region', { name: 'Notifications' })
      .getByText('Product review could not be completed'),
  ).toBeVisible()
  await selected(page, 'Product review')
  await expect(action(page)).toBeEnabled()
}

async function wheel(page: Page, book: string) {
  await open(page, book, 'large')
  const active = tab(page, 'Stage 25 In progress')
  await centered(active)
  await active.hover()
  const frame = viewport(page)
  const left = await frame.evaluate((el) => el.scrollLeft)
  const top = await page.evaluate(() => scrollY)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(top)
  expect(await frame.evaluate((el) => el.scrollLeft)).toBe(left)
}

async function motion(page: Page, book: string, reduce = false) {
  await page.emulateMedia({
    reducedMotion: reduce ? 'reduce' : 'no-preference',
  })
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { flowTransitions: seen })
    document.addEventListener('transitionrun', (event) => {
      const el = event.target
      if (!(el instanceof Element)) return
      if (el.hasAttribute('data-flow-mark'))
        seen.push('mark ' + event.propertyName)
      if (el.hasAttribute('data-flow-panel'))
        seen.push('panel ' + event.propertyName)
    })
  })
  await open(page, book)
  const transitions = () =>
    page.evaluate(async () => {
      await Promise.allSettled(
        document
          .getAnimations()
          .filter((animation) => animation instanceof CSSTransition)
          .map((animation) => animation.finished),
      )
      return (
        window as typeof window & { flowTransitions: string[] }
      ).flowTransitions.sort()
    })
  expect(await transitions()).toEqual([])
  await action(page).click()
  await selected(page, 'Product review')
  const marks = reduce ? ['mark opacity'] : ['mark opacity', 'mark scale']
  await expect.poll(transitions).toEqual([...marks, 'panel opacity'])
  await tab(page, 'Security review In progress').click()
  await selected(page, 'Security review')
  await expect
    .poll(transitions)
    .toEqual([...marks, 'panel opacity', 'panel opacity'])
}

async function dense(page: Page, book: string) {
  await open(page, book, 'dense')
  const list = page.getByRole('tablist')
  await expect(list.getByRole('tab')).toHaveCount(50)
  expect(await list.locator('*').count()).toBeLessThan(1500)
  await expect(tab(page, 'Stage 31 Pending')).toHaveAccessibleDescription(
    /Stage 1, Stage 2, .*Stage 10, Stage 30$/,
  )
  const layer = list.locator('svg[data-flow-links][aria-hidden="true"]')
  await expect(layer).toHaveCount(1)
  await expect(layer.locator('path')).toHaveCount(249)
  const expected = Array.from({ length: 49 }, (_, i) => [i, i + 1])
  for (let from = 0; from < 10; from++)
    for (let to = 30; to < 50; to++) expected.push([from, to])
  await expect
    .poll(() =>
      list.evaluate((el) => {
        const tabs = Array.from(el.querySelectorAll('[role=tab]'), (tab) =>
          tab.getBoundingClientRect(),
        )
        const layer = el.querySelector('[data-flow-links]')
        if (!layer) throw new Error('No layer with lines')
        const origin = layer.getBoundingClientRect().left
        const paths = layer.querySelectorAll<SVGPathElement>('path')
        return Array.from(paths, (path) => {
          // Unlike the client rectangle, this box leaves the stroke out.
          const { x, width } = path.getBBox()
          const left = origin + x
          const from = tabs.findIndex((tab) => Math.abs(tab.right - left) < 1)
          const to = tabs.findIndex(
            (tab) => Math.abs(tab.left - left - width) < 1,
          )
          return [from, to]
        })
      }),
    )
    .toEqual(expect.arrayContaining(expected))
}

export const workflowFlows = {
  dense,
  scrolling,
  isolatedScroll,
  selection,
  completion,
  unavailable,
  refusal,
  wheel,
  motion,
  reducedMotion: (page: Page, book: string) => motion(page, book, true),
}
