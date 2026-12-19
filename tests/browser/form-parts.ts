import { expect, type Locator, type Page } from '@playwright/test'

export const formStories = {
  sheet: 'textarea--sheet',
  select: 'select--all',
  options: 'searchselect--all',
  people: 'searchselect--all',
  searching: 'searchselect--all',
  one: 'fieldlist--one',
  two: 'fieldlist--two',
  block: 'block--list',
  empty: 'emptystate--inside-block',
  details: 'field--details',
}
export type FormState = keyof typeof formStories
export async function openForm(
  page: Page,
  storybook: string,
  story: string,
  theme = 'light',
  density = 'comfortable',
  locale = 'en',
) {
  await page.goto(
    storybook +
      '/iframe.html?viewMode=story&embed=true&autoplay=false&id=ui-' +
      story +
      '&args=theme:' +
      theme +
      ';density:' +
      density +
      ';locale:' +
      locale,
  )
  const root = page.locator('#storybook-root')
  const scope = root.locator('[data-theme]')
  await expect(scope).toBeVisible()
  await expect(scope).toHaveAttribute('data-theme', theme)
  await expect(scope).toHaveAttribute('data-density', density)
  await expect(root.locator('[lang]')).toHaveAttribute('lang', locale)
  return scope
}

function combo(page: Page, name: string) {
  return page.getByRole('combobox', { name, exact: true })
}
function edit(page: Page, name: string) {
  return page.getByRole('button', { name: 'Edit ' + name })
}
async function focus(target: Locator) {
  await expect(target).toBeFocused()
  await expect(target).toBeInViewport({ ratio: 1 })
}
export async function prepareForm(
  page: Page,
  state: FormState,
  locale: string,
) {
  const zh = locale === 'zh-CN'
  const status = zh ? '状态' : 'Status'
  const owner = zh ? '负责人' : 'Assignee'
  const people = zh ? '评审人' : 'Reviewers'
  if (state === 'sheet') {
    for (const index of [0, 1]) {
      const controls = [
        page.getByRole('textbox', { name: zh ? '标题' : 'Title' }),
        combo(page, status),
        combo(page, owner),
        page.getByRole('button', { name: zh ? '保存草稿' : 'Save draft' }),
      ]
      const rects = await Promise.all(
        controls.map((control) => control.nth(index).boundingBox()),
      )
      for (const rect of rects) {
        expect(rect?.height).toBe(index === 0 ? 28 : 32)
        expect(rect?.y).toBe(rects[0]?.y)
      }
    }
  }
  if (state === 'one' || state === 'two') {
    const labels = page.getByRole('term')
    const first = await labels.first().boundingBox()
    const second = await labels.nth(1).boundingBox()
    expect(first?.width).toBe(96)
    expect(first?.y === second?.y).toBe(state === 'two')
  }
  if (
    state !== 'select' &&
    state !== 'options' &&
    state !== 'people' &&
    state !== 'searching'
  )
    return
  const trigger = combo(
    page,
    state === 'people' ? people : state === 'searching' ? owner : status,
  )
  const anchor = await trigger.boundingBox()
  await trigger.click()
  await expect(page.getByRole('option').first()).toBeVisible()
  if (state !== 'select') {
    const input = combo(
      page,
      state === 'options'
        ? zh
          ? '筛选选项'
          : 'Filter options'
        : zh
          ? '搜索成员'
          : 'Search people',
    )
    await focus(input)
    if (state === 'searching') {
      await input.fill(zh ? '陈' : 'a')
      await expect(
        page.getByRole('status', { name: zh ? '正在搜索…' : 'Searching…' }),
      ).toBeVisible()
    }
  }
  const popup = page.getByRole(state === 'select' ? 'listbox' : 'dialog')
  await expect(popup).toBeVisible()
  await expect
    .poll(async () => (await popup.boundingBox())?.width)
    .toBeGreaterThanOrEqual(anchor?.width ?? 0)
  await page.mouse.move(0, 0)
}

async function textarea(page: Page, base: string) {
  await openForm(page, base, 'textarea--all')
  const input = page.getByRole('textbox', { name: 'Description' })
  await input.click()
  const before = await page.evaluate(() => window.scrollY)
  for (const [lines, height] of [
    [3, 84],
    [4, 106],
    [12, 282],
    [18, 282],
    [1, 84],
  ] as const) {
    await input.fill('line\n'.repeat(lines - 1) + 'end')
    await expect(input).toHaveCSS('height', String(height) + 'px')
    expect(await page.evaluate(() => window.scrollY)).toBe(before)
    await focus(input)
  }
}

async function composition(page: Page, base: string) {
  await openForm(page, base, formStories.options)
  const trigger = combo(page, 'Status')
  await trigger.click()
  const input = combo(page, 'Filter options')
  await focus(input)
  await input.fill('done')
  await expect(page.getByRole('option', { name: 'Done' })).toBeVisible()
  await input.dispatchEvent('compositionstart')
  for (const key of ['Enter', 'Escape']) {
    await input.dispatchEvent('keydown', {
      key,
      isComposing: true,
      bubbles: true,
      cancelable: true,
    })
    await focus(input)
    await expect(trigger).toContainText('In progress')
  }
  await input.dispatchEvent('compositionend')
  await input.press('Enter')
  await focus(trigger)
  await expect(trigger).toContainText('Done')
}
async function remote(page: Page, base: string) {
  await openForm(page, base, 'searchselect--pending')
  const trigger = combo(page, 'Assignee')
  await trigger.click()
  const input = combo(page, 'Search people')
  await focus(input)
  const old = page.getByRole('option', { name: 'Maya Patel' })
  await expect(old).toBeVisible()
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  const row = await old.evaluateHandle((node) => ({
    node,
    top: node.getBoundingClientRect().top,
  }))
  await input.fill('ame')
  await expect(page.getByRole('status', { name: 'Searching…' })).toBeVisible()
  await input.press('Enter')
  await focus(input)
  expect(
    await row.evaluate(
      ({ node, top }) =>
        node.isConnected && node.getBoundingClientRect().top === top,
    ),
  ).toBe(true)
  await page
    .getByText('Release latest search', { exact: true })
    .dispatchEvent('click')
  await expect(old).toBeHidden()
  await expect(page.getByRole('option', { name: 'Amelia Chen' })).toBeVisible()
  await input.press('Enter')
  await focus(trigger)
  await expect(trigger).toContainText('Amelia Chen')
}
async function keyboard(page: Page, base: string) {
  await openForm(page, base, formStories.people)
  const trigger = combo(page, 'Reviewers')
  await trigger.focus()
  await page.keyboard.press('Enter')
  const input = combo(page, 'Search people')
  await focus(input)
  await input.press('Backspace')
  await expect(
    page.getByRole('option', { name: 'Release agent', selected: false }),
  ).toBeVisible()
  await input.fill('maya')
  await input.press('Enter')
  await focus(input)
  await expect(
    page.getByRole('option', { name: 'Maya Patel', selected: true }),
  ).toBeVisible()
  await input.press('Escape')
  await focus(trigger)
  await trigger.press('Enter')
  await expect(page.getByRole('option').first()).toHaveAccessibleName(
    'Maya Patel',
  )
}
async function editing(page: Page, base: string) {
  await openForm(page, base, formStories.details)
  const title = edit(page, 'title')
  await title.click()
  const input = page.getByRole('textbox', { name: 'Title' })
  await focus(input)
  await input.fill('Revised title')
  await input.dispatchEvent('keydown', {
    key: 'Escape',
    isComposing: true,
    keyCode: 229,
  })
  await focus(input)
  await input.press('Escape')
  await focus(title)
  await expect(title).toContainText('Revised title')
  await title.press('Tab')
  const status = edit(page, 'status')
  await focus(status)
  await status.press('Enter')
  const trigger = combo(page, 'Status')
  await focus(trigger)
  await trigger.press('Enter')
  const search = combo(page, 'Filter options')
  await focus(search)
  await search.press('Escape')
  await focus(trigger)
  await trigger.press('Escape')
  await focus(status)
}
async function positions(page: Page, base: string) {
  await openForm(page, base, formStories.details)
  const terms = page.getByRole('term')
  await expect(terms.first()).toBeVisible()
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await expect(terms).toHaveCount(10)
  const rows = await page.evaluateHandle(() =>
    Array.from(document.querySelectorAll('dt,dd,h2,header'), (node) => ({
      node,
      rect: node.getBoundingClientRect(),
    })),
  )
  async function stable() {
    expect(
      await rows.evaluate((entries) =>
        entries.every(({ node, rect }) => {
          const now = node.getBoundingClientRect()
          return (
            node.isConnected &&
            now.x === rect.x &&
            now.y === rect.y &&
            now.width === rect.width &&
            now.height === rect.height
          )
        }),
      ),
    ).toBe(true)
  }
  for (const name of [
    'title',
    'description',
    'assignee',
    'reviewers',
    'link',
    'schedule',
  ]) {
    const button = edit(page, name)
    await button.click()
    await expect(button).toBeHidden()
    await stable()
    await page.keyboard.press('Escape')
    await focus(button)
    await stable()
  }
}
export const formFlows = {
  textarea,
  composition,
  remote,
  keyboard,
  editing,
  positions,
}
