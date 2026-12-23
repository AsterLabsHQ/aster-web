import { expect, type Locator, type Page } from '@playwright/test'
import { checkFonts, pinFonts } from './fonts'
import { openForm } from './form-parts'

const pictures = {
  sheet: ['switch--sheet', 800, 710],
  settings: ['switch--settings', 720, 500],
  narrow: ['switch--settings', 360, 684],
  breadcrumb: ['breadcrumb--all', 640, 180],
} as const
type Picture = keyof typeof pictures
export const choicePictures = Object.keys(pictures) as Picture[]

export async function choicePicture(
  page: Page,
  book: string,
  state: Picture,
  theme: string,
  density: string,
  locale: string,
) {
  const [story, width, height] = pictures[state]
  await page.setViewportSize({ width, height })
  const scope = await openForm(page, book, story, theme, density, locale)
  await expect(
    scope.getByRole(state === 'breadcrumb' ? 'list' : 'switch').last(),
  ).toBeVisible()
  return scope
}

async function focused(target: Locator) {
  await expect(target).toBeFocused()
  await expect(target).toBeInViewport({ ratio: 1 })
}

async function pending(page: Page, book: string) {
  // Hold the reply until both presses have reached the switch.
  await page.addInitScript(() => {
    window.setTimeout = new Proxy(window.setTimeout, {
      apply: (start, scope, [run, delay, ...rest]: unknown[]): unknown =>
        Reflect.apply(start, scope, [
          run,
          delay === 400 ? 600000 : delay,
          ...rest,
        ]),
    })
  })
  await openForm(page, book, 'switch--settings')
  const owners = page.getByRole('switch', { name: 'Notify owners' })
  await expect(owners).toBeVisible()
  await expect(owners).not.toBeChecked()
  await owners.getByText('Notify owners').click()
  await expect(owners).toBeChecked()
  await expect(owners).toHaveAttribute('aria-busy', 'true')
  const summary = page.getByRole('switch', { name: 'Weekly summary' })
  await summary.focus()
  await page.keyboard.press('Space')
  await expect(summary).not.toBeChecked()
  await expect(summary).toHaveAttribute('aria-busy', 'true')
  await focused(summary)
  await page.keyboard.press('Space')
  await expect(summary).not.toBeChecked()
  await focused(summary)
}

async function refusal(page: Page, book: string) {
  await openForm(page, book, 'switch--settings')
  const summary = page.getByRole('switch', { name: 'Weekly summary' })
  await expect(summary).toBeVisible()
  await summary.click()
  await expect(page.getByRole('alert')).toHaveText(
    'Weekly summaries are required for this project.',
  )
  await page.keyboard.press('F6')
  await expect(
    page.getByRole('alertdialog', {
      name: 'Weekly summaries are required for this project.',
    }),
  ).toBeVisible()
  await expect(summary).toBeChecked()
  await expect(summary).not.toHaveAttribute('aria-busy', 'true')
}

async function reason(page: Page, book: string) {
  await openForm(page, book, 'switch--all')
  const approval = page.getByRole('switch', { name: 'Approval reminders' })
  const hint = page.getByRole('tooltip')
  const text = 'Your organization requires approval reminders.'
  await expect(approval).toBeVisible()
  await expect(approval).toHaveAccessibleDescription(text)
  const track = approval.locator('[data-switch-track]')
  await expect(track).toHaveCSS('opacity', '0.6')
  async function anchoredHint() {
    await expect(hint).toHaveText(text)
    await expect(hint).toBeVisible()
    await expect
      .poll(async () => {
        const box = await track.boundingBox()
        const popup = await hint.boundingBox()
        if (!box || !popup) throw Error('Missing switch or hint')
        return Math.abs(box.x + box.width / 2 - popup.x - popup.width / 2)
      })
      .toBeLessThan(1)
  }
  await page.getByRole('switch', { name: 'Notify me of new comments' }).focus()
  await page.keyboard.press('Tab')
  await focused(approval)
  await anchoredHint()
  await page.keyboard.press('Tab')
  await expect(hint).toBeHidden()
  await approval.getByText('Approval reminders').hover()
  await anchoredHint()
}

async function checkbox(page: Page, book: string) {
  await page.goto(
    book +
      '/iframe.html?viewMode=story&embed=true&autoplay=false&id=ui-checkbox--all',
  )
  const box = page.getByRole('checkbox', { name: 'Include archived items' })
  await expect(box).toBeVisible()
  const mixed = page.getByRole('checkbox', { name: 'Select all visible rows' })
  const disabled = page.getByRole('checkbox', {
    name: 'Locked by workflow rule',
  })
  const paint = (control: Locator) =>
    control.locator(':scope > span').evaluate((el): [string, string] => {
      const style = getComputedStyle(el)
      return [style.borderTopColor, style.backgroundColor]
    })
  const [restingBorder, restingFill] = await paint(box)
  const [solidBorder, solidFill] = await paint(mixed)
  expect(solidBorder).toBe(solidFill)
  await expect(mixed.locator('svg')).toHaveCSS('stroke-width', '3px')
  const boxFace = box.locator(':scope > span')
  await box.hover()
  await expect(boxFace).toHaveCSS('border-top-color', solidBorder)
  await expect(boxFace).not.toHaveCSS('background-color', restingFill)
  await expect(boxFace).not.toHaveCSS('background-color', solidFill)
  await box.click()
  await expect(box).toBeChecked()
  await expect(boxFace).toHaveCSS('border-top-color', solidBorder)
  await expect(boxFace).toHaveCSS('background-color', solidFill)
  await expect(box.locator('svg')).toHaveCSS('stroke-width', '3px')
  const disabledFace = disabled.locator(':scope > span')
  await disabled.hover()
  await expect(disabledFace).toHaveCSS('border-top-color', restingBorder)
  await expect(disabledFace).toHaveCSS('background-color', restingFill)
  await disabled.click({ force: true })
  await expect(disabled).not.toBeChecked()
  await expect(mixed).toHaveAttribute('aria-checked', 'mixed')
}

async function radio(page: Page, book: string) {
  await openForm(page, book, 'radio-group--all')
  const email = page.getByRole('radio', { name: 'Email' })
  const inbox = page.getByRole('radio', { name: 'Inbox' })
  await expect(email).toBeVisible()
  await expect(page.getByText('Add a phone number first.')).toBeVisible()
  await page.keyboard.press('Tab')
  await focused(email)
  await page.keyboard.press('ArrowDown')
  await focused(inbox)
  await expect(inbox).toBeChecked()
  await page.keyboard.press('ArrowUp')
  await focused(email)
  await expect(email).toBeChecked()
  await page.keyboard.press('Tab')
  const space = page.getByRole('radio', { name: 'Space' })
  const restricted = page.getByRole('radio', { name: 'Private' })
  const unavailable = page.getByRole('radio', { name: 'Organization' })
  await focused(space)
  const border = (card: Locator) =>
    card.evaluate((el) => getComputedStyle(el).borderTopColor)
  const selected = await border(space)
  const resting = await border(restricted)
  await restricted.hover()
  await expect(restricted).not.toHaveCSS('border-top-color', resting)
  await space.hover()
  await expect(space).toHaveCSS('border-top-color', selected)
  await expect(restricted).toHaveCSS('border-top-color', resting)
  await unavailable.hover()
  await expect(unavailable).toHaveCSS('border-top-color', resting)
}

async function alignment(page: Page, book: string) {
  for (const [density, locale] of [
    ['comfortable', 'zh-CN'],
    ['compact', 'en'],
  ] as const) {
    await page.setViewportSize({ width: 152, height: 900 })
    const scope = await openForm(
      page,
      book,
      'switch--sheet',
      'light',
      density,
      locale,
    )
    const rows = page.locator(
      '[role="switch"][aria-labelledby], [role="radio"]',
    )
    await expect(rows.last()).toBeVisible()
    await pinFonts(page)
    await checkFonts(scope, scope)
    const wrapped = await rows.evaluateAll((controls) => {
      const roles = new Set<string>()
      for (const row of controls) {
        const label = document.getElementById(
          row.getAttribute('aria-labelledby') ?? '',
        )
        const mark = row.querySelector(':scope > .rounded-full')
        if (!label?.parentElement || !mark)
          throw Error('Missing label or control')
        const line = parseFloat(getComputedStyle(label).lineHeight)
        const top = label.parentElement.getBoundingClientRect().top
        const box = mark.getBoundingClientRect()
        if (box.top + box.height / 2 !== top + line / 2)
          throw Error('Misaligned ' + label.textContent)
        if (label.getClientRects().length > 1)
          roles.add(row.getAttribute('role') ?? '')
      }
      return [...roles].sort()
    })
    expect(wrapped).toEqual(['radio', 'switch'])
  }
}

async function checkSpacing(path: Locator) {
  await expect
    .poll(() =>
      path.evaluate((nav) => {
        const range = document.createRange()
        let edge = nav.getBoundingClientRect().left
        const distances: number[] = []
        for (const item of nav.querySelectorAll('li')) {
          const button = item.querySelector('button')
          range.selectNodeContents(button ?? item)
          const label =
            button?.querySelector('svg')?.getBoundingClientRect() ??
            range.getBoundingClientRect()
          distances.push(label.left - edge)
          const slash = item
            .querySelector('[data-path-divider]')
            ?.getBoundingClientRect()
          if (slash !== undefined) {
            distances.push(slash.left - label.right)
            edge = slash.right
          }
        }
        return (
          distances.length > 0 &&
          Math.abs(distances[0] ?? 1) < 0.005 &&
          distances.slice(1).every((gap) => Math.abs(gap - 12) < 0.5)
        )
      }),
    )
    .toBe(true)
}

async function breadcrumb(page: Page, book: string) {
  const resize = (width: number) => page.setViewportSize({ width, height: 480 })
  await resize(640)
  const scope = await openForm(page, book, 'breadcrumb--fluid')
  const path = page.getByRole('navigation', { name: 'Location' })
  const more = path.getByRole('button', { name: 'More locations' })
  const current = path.locator('[aria-current="page"]')
  const clipped = () =>
    current.evaluate((item) => {
      const text = item.firstElementChild ?? item
      return text.scrollWidth > text.clientWidth
    })
  const items = path.getByRole('listitem')
  const ancestors = ['Product design', 'All projects', 'Mobile workspace']
  const title = 'Project settings'
  await expect(current).toBeVisible()
  await pinFonts(page)
  await checkFonts(scope, scope)
  await expect(items).toHaveText([...ancestors, title])
  await checkSpacing(path)
  await resize(304)
  await expect(items).toHaveText(['Product design', '', title])
  await checkSpacing(path)
  await expect.poll(clipped).toBe(false)
  await more.focus()
  await resize(208)
  await expect(items).toHaveText(['', title])
  await checkSpacing(path)
  await focused(more)
  await expect(current).toBeInViewport({ ratio: 1 })
  await expect.poll(clipped).toBe(false)
  await resize(128)
  const hintTrigger = current.locator('span')
  await expect(hintTrigger).toBeVisible()
  await expect.poll(clipped).toBe(true)
  await expect(hintTrigger).toHaveAttribute('tabindex', '0')
  await focused(more)
  await page.keyboard.press('Tab')
  await focused(hintTrigger)
  await expect(page.getByRole('tooltip')).toHaveText(title)
  await resize(208)
  await expect.poll(clipped).toBe(false)
  await expect(page.getByRole('tooltip')).toBeHidden()
  await focused(hintTrigger)
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('tooltip')).toBeHidden()
  await focused(more)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem')).toHaveText(ancestors)
  await focused(page.getByRole('menuitem', { name: 'Product design' }))
  await page.keyboard.press('ArrowDown')
  await focused(page.getByRole('menuitem', { name: 'All projects' }))
  await page.keyboard.press('Enter')
  await expect(current).toHaveText('All projects')
}

export const choiceFlows = {
  checkbox,
  pending,
  refusal,
  reason,
  radio,
  alignment,
  breadcrumb,
}
