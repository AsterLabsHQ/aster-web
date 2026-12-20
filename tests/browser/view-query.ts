import { expect, type Locator, type Page } from '@playwright/test'
import { openForm } from './form-parts'

export const viewPictures = [
  'toolbar',
  'panel',
  'group',
  'editor',
  'narrow',
  'unknown',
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
  width = 1080,
) {
  await page.setViewportSize({ width, height: 680 })
  await openForm(page, book, 'viewtoolbar--' + story)
  await expect(filter(page)).toBeVisible()
}
async function pauseStory(page: Page, book: string) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await open(page, book)
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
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
async function done(page: Page) {
  await filter(page).click()
  await option(page, 'Status').click()
  await option(page, 'Done').click()
  await closeList(page)
  await dismiss(page)
}
export async function picture(
  page: Page,
  story: string,
  state: Picture,
  theme: string,
  density: string,
  locale: string,
) {
  const example = state === 'narrow' || state === 'unknown' ? state : 'panel'
  await page.setViewportSize({
    width: state === 'narrow' ? 512 : state === 'unknown' ? 800 : 1040,
    height:
      state === 'group'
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
    await page.setViewportSize({ width: 1080, height: 650 })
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
    await button(page, 'Remove Title').click()
    await focus(combo(page, 'Field').nth(1))
    await expect(combo(page, 'Field').nth(1)).toContainText('Estimate')
    await button(page, 'Clear all').click()
    await focus(button(page, 'Add condition'))
    await button(page, 'Add condition').click()
    await focus(combo(page, 'Search fields'))
    await closeList(page)
    await button(page, 'Remove Field').click()
    await focus(button(page, 'Add condition'))
  },
  async composition(page: Page, book: string) {
    await open(page, book)
    await filter(page).click()
    await option(page, 'Title').click()
    const input = page.getByRole('textbox', { name: 'Title value' })
    await focus(input)
    await input.dispatchEvent('compositionstart')
    await input.fill('plan')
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
    await expect(page.getByText('Enter a number')).toBeVisible()
    await page.clock.fastForward(310)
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
    await input.dispatchEvent('compositionstart')
    await input.fill('planning')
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
    await trigger.click()
    const start = page.getByRole('textbox', { name: 'Start' })
    await focus(start)
    await start.fill('2026-01-03')
    await page.getByRole('textbox', { name: 'End' }).fill('2026-01-08')
    await page.keyboard.press('Escape')
    await focus(trigger)
    await expect(trigger).toContainText('2026-01-08')
    await dismiss(page)
  },
  async unfinished(page: Page, book: string) {
    await open(page, book, 'panel')
    const chip = button(page, 'Title contains plan')
    await chip.click()
    const input = page.getByRole('textbox', { name: 'Title value' })
    await input.fill('')
    await input.press('Enter')
    await expect(filter(page)).toHaveAccessibleName('Filter 5 conditions')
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
