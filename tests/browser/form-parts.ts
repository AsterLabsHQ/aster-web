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
export async function expectScrim(page: Page) {
  const scrim = page.locator('[data-overlay-host] .bg-scrim')
  await expect(scrim).toBeVisible()
  const color = await scrim.evaluate((el) => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--scrim)'
    el.append(probe)
    const paint = getComputedStyle(probe).color
    probe.remove()
    return paint
  })
  await expect(scrim).toHaveCSS('background-color', color)
  await expect(scrim).toHaveCSS('opacity', '1')
  expect(await scrim.boundingBox()).toEqual({
    x: 0,
    y: 0,
    ...page.viewportSize(),
  })
}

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
  // Loading the page is not under test, and a busy machine can take seconds.
  await scope.waitFor()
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
  const search = combo(page, 'Filter options')
  await focus(search)
  await search.press('Escape')
  await focus(status)
  await status.click()
  await page.getByRole('option', { name: 'Done' }).click()
  await focus(status)
  await expect(status).toHaveAccessibleName('Edit status Done')
  await status.click()
  await focus(search)
  await title.click()
  await focus(input)
}
async function positions(page: Page, base: string) {
  await openForm(page, base, formStories.details)
  const terms = page.getByRole('term')
  await expect(terms.first()).toBeVisible()
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await expect(terms).toHaveCount(10)
  const edges = await page
    .getByRole('definition')
    .last()
    .evaluate((node) => {
      function edge(text: string) {
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
        for (let child = walker.nextNode(); child; child = walker.nextNode()) {
          if (
            child.textContent !== text ||
            child.parentElement?.closest('[aria-hidden]')
          )
            continue
          const range = document.createRange()
          range.setStart(child, 0)
          range.setEnd(child, 1)
          return range.getBoundingClientRect().left
        }
        throw Error(text)
      }
      return [edge('8 hours'), edge('Save failed')]
    })
  expect(edges[0]).toBe(edges[1])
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
    if (name === 'assignee' || name === 'reviewers')
      await focus(combo(page, 'Search people'))
    if (name === 'schedule')
      await focus(page.getByRole('textbox', { name: 'Start' }))
    await stable()
    await page.keyboard.press('Escape')
    await focus(button)
    await stable()
  }
}

async function schedule(page: Page, base: string) {
  await openForm(page, base, formStories.details)
  const button = edit(page, 'schedule')
  await button.click()
  await focus(page.getByRole('textbox', { name: 'Start' }))
  for (const day of [14, 18])
    await page
      .getByRole('button', {
        name: new RegExp('December ' + String(day) + ', 2026'),
      })
      .click()
  await focus(button)
  await expect(button).toContainText('2026-12-14 → 2026-12-18')
}
async function multiline(page: Page, base: string) {
  await openForm(page, base, formStories.details)
  const button = edit(page, 'description')
  const input = page.getByRole('textbox', { name: 'Description' })
  await button.click()
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  for (const n of [1, 20]) {
    const text = Array<string>(n).fill('Description').join('\n')
    await input.fill(text)
    const height = String(18 + n * 22) + 'px'
    await expect(input).toHaveCSS('height', height)
    const next = await page
      .getByRole('term')
      .nth(4)
      .evaluateHandle((node) => ({ node, y: node.getBoundingClientRect().y }))
    await input.press('Escape')
    await expect(button).toBeFocused()
    await expect(button).toHaveCSS('height', height)
    expect(
      await next.evaluate(
        ({ node, y }) =>
          node.isConnected && node.getBoundingClientRect().y === y,
      ),
    ).toBe(true)
    await button.press('Enter')
    await expect(input).toBeFocused()
    await expect(input).toHaveValue(text)
    expect(
      await next.evaluate(
        ({ node, y }) =>
          node.isConnected && node.getBoundingClientRect().y === y,
      ),
    ).toBe(true)
  }
}
async function hint(page: Page, base: string) {
  await openForm(page, base, formStories.details)
  const button = edit(page, 'title')
  const tip = page.getByRole('tooltip')
  const title =
    'Prepare the release plan for the next maintenance window and confirm delivery dates'
  await button.click()
  const input = page.getByRole('textbox', { name: 'Title' })
  await input.fill(title)
  await page.mouse.move(0, 0)
  await input.press('Escape')
  await focus(button)
  await expect(tip).toHaveText(title)
  await button.press('Tab')
  await expect(tip).toBeHidden()
  await button.hover()
  await expect(tip).toHaveText(title)
  await button.click()
  await focus(input)
  await expect(tip).toBeHidden()
}
async function accessible(page: Page, base: string) {
  await openForm(page, base, formStories.options)
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  const tags = combo(page, 'Labels')
  await expect(
    tags.getByText('+1', { exact: true }).filter({ visible: true }),
  ).toBeVisible()
  const values = [
    ['Status', 'In progress'],
    ['Labels', 'In progress Planned In review Blocked 1 more option Done'],
    ['Assignee', 'To fill in'],
  ] as const
  for (const [name, value] of values) {
    const trigger = page.getByRole('combobox', {
      name,
      exact: true,
      expanded: false,
    })
    await expect(trigger).toHaveAccessibleDescription('')
    await expect(trigger).toMatchAriaSnapshot(
      '- combobox "' + name + '": ' + value,
    )
  }
  if (page.context().browser()?.browserType().name() === 'chromium') {
    const session = await page.context().newCDPSession(page)
    try {
      const { nodes } = await session.send('Accessibility.getFullAXTree')
      for (const [name, value] of values) {
        const trigger = nodes.find(
          (node) =>
            node.role?.value === 'combobox' && node.name?.value === name,
        )
        expect(trigger?.value?.value).toBe(value)
      }
    } finally {
      await session.detach()
    }
  }
  const empty = combo(page, 'Assignee')
  await empty.click()
  await focus(combo(page, 'Search people'))
  await expect(
    page.getByRole('combobox', { name: 'Assignee', expanded: true }),
  ).toBeVisible()
  await page.getByRole('option', { name: 'Maya Patel' }).click()
  await focus(empty)
  await expect(empty).toContainText('Maya Patel')
}
async function readOnlyHint(page: Page, base: string) {
  await page.setViewportSize({ width: 220, height: 640 })
  await openForm(page, base, formStories.one)
  const owner = page
    .getByRole('definition')
    .filter({ hasText: 'Maya Patel' })
    .locator('[tabindex]')
  await owner.focus()
  await expect(page.getByRole('tooltip')).toHaveText('Maya Patel')
  await page.setViewportSize({ width: 640, height: 640 })
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await focus(owner)
}

export const formFlows = {
  readOnlyHint,
  accessible,
  hint,
  multiline,
  schedule,
  textarea,
  composition,
  remote,
  keyboard,
  editing,
  positions,
}
