import { preview } from 'vite'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import axe from 'axe-core'
const fontRoot = 'node_modules/@fontsource/noto-sans-sc/'
const styles =
  [400, 500, 600]
    .map((weight) =>
      readFileSync(fontRoot + String(weight) + '.css', 'utf8').replaceAll(
        './files/',
        '/fonts/',
      ),
    )
    .join('\n') +
  '\n:root{--aster-sans:"Inter Variable","Noto Sans SC",sans-serif!important}'

async function pinFonts(page: Page) {
  await page.route('**/fonts/*', (r) =>
    r.fulfill({ path: fontRoot + 'files/' + basename(r.request().url()) }),
  )
  await page.route('**/test-fonts.css', (route) =>
    route.fulfill({ contentType: 'text/css', body: styles }),
  )
  await page.addStyleTag({ url: '/test-fonts.css' })
}

const pinned = [
  readFileSync('packages/ui/src/styles.css', 'utf8'),
  styles,
].flatMap((css) =>
  Array.from(css.matchAll(/@font-face\s*\{([^}]+)\}/g), ([, rule]) => {
    const property = (key: string) => {
      const value = new RegExp(key + '\\s*:\\s*([^;]+)').exec(rule ?? '')?.[1]
      if (value === undefined) throw Error('Missing pinned font ' + key)
      return value.replaceAll(/['"]/g, '').trim()
    }
    return {
      family: property('font-family'),
      weight: property('font-weight'),
      range: property('unicode-range'),
      src: property('src'),
    }
  }),
)

async function checkFonts(root: Locator, sample: Locator) {
  await expect(sample).toHaveCSS(
    'font-family',
    /^["']?Inter Variable["']?,\s*["']?Noto Sans SC["']?,\s*sans-serif$/,
  )
  const failed = new Set<string>()
  const record = (request: import('@playwright/test').Request) => {
    if (request.resourceType() === 'font') failed.add(request.url())
  }
  const page = root.page()
  page.on('requestfailed', record)
  try {
    await root.evaluate(async (element, pins) => {
      element.getBoundingClientRect()
      await document.fonts.ready
      const weights = new Map<string, Set<string>>()
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement
        const text = node.textContent ?? ''
        if (!text.trim() || !parent || parent.getClientRects().length === 0)
          continue
        const weight = getComputedStyle(parent).fontWeight
        const chars = weights.get(weight) ?? new Set<string>()
        for (const char of text.trim())
          if (!/[\n\r\t]/.test(char)) chars.add(char)
        weights.set(weight, chars)
      }
      if (!weights.size) throw Error('No rendered font samples')
      const ranges = (range: string) =>
        range.split(',').map((part) => {
          const [lo, hi = lo] = part.trim().slice(2).split('-')
          return [parseInt(lo ?? '', 16), parseInt(hi ?? '', 16)] as const
        })
      const faces = Array.from(document.fonts)
      const required = new Map<(typeof pins)[number], Set<string>>()
      for (const [weight, chars] of weights) {
        const candidates = pins
          .filter((p) => p.weight === weight || p.weight === '100 900')
          .map((p) => ({ p, spans: ranges(p.range) }))
        const requireChar = (char: string, family?: string) => {
          const point = char.codePointAt(0) ?? NaN
          const matches = candidates.filter(
            ({ p, spans }) =>
              (family === undefined || family === p.family) &&
              spans.some(([lo, hi]) => point >= lo && point <= hi),
          )
          const first = matches[0]?.p.family
          if (first === undefined)
            throw Error(
              'Uncovered ' +
                (family ?? 'Inter Variable / Noto Sans SC') +
                ' ' +
                weight +
                ' U+' +
                point.toString(16),
            )
          for (const { p } of matches)
            if (p.family === first) {
              const sample = required.get(p) ?? new Set<string>()
              sample.add('U+' + point.toString(16))
              required.set(p, sample)
            }
        }
        for (const char of chars) requireChar(char)
        requireChar('A', 'Inter Variable')
        requireChar('中', 'Noto Sans SC')
      }
      const loads = Array.from(required, ([pin, points]) => {
        const range = JSON.stringify(ranges(pin.range))
        const face = faces.find(
          (f) =>
            f.family.replaceAll(/['"]/g, '') === pin.family &&
            f.weight === pin.weight &&
            JSON.stringify(ranges(f.unicodeRange)) === range,
        )
        const detail = () =>
          [
            pin.family,
            pin.weight,
            pin.range,
            Array.from(points).join(','),
            face?.status ?? 'missing',
            pin.src,
          ].join(' ')
        if (!face) throw Error(detail())
        return { face, detail }
      })
      await Promise.all(
        loads.map(async ({ face, detail }) => {
          try {
            await Promise.all([face.load(), face.loaded])
          } catch {
            throw Error(detail())
          }
        }),
      )
      await document.fonts.ready
      for (const { face, detail } of loads)
        if (face.status !== 'loaded') throw Error(detail())
      for (const f of faces)
        if (f.status === 'error')
          throw Error([f.family, f.weight, f.unicodeRange, f.status].join(' '))
    }, pinned)
  } catch (error) {
    throw Error(String(error) + ' ' + [...failed].join(', '), { cause: error })
  } finally {
    page.off('requestfailed', record)
  }
}
test('missing font subset', async ({ page }) => {
  await page.route('**/runtime-config.json', (r) =>
    r.fulfill({ json: { locale: 'en', deployment: 'cloud' } }),
  )
  await page.goto('/')
  await page.getByTestId('brand').waitFor()
  await pinFonts(page)
  const failed: string[] = []
  await page.route('**/fonts/*-400-normal.woff*', async (route) => {
    failed.push(route.request().url())
    await route.abort()
  })
  await page.evaluate(() => {
    const probe = document.createElement('p')
    probe.id = 'font-probe'
    probe.textContent = '中'
    document.body.append(probe)
  })
  const body = page.locator('#font-probe')
  await expect(checkFonts(body, body)).rejects.toThrow(
    /Noto Sans SC 400 .*U\+4e2d.*error.*\/fonts\/.*woff2/,
  )
  expect(failed.some((url) => url.endsWith('.woff2'))).toBe(true)
  expect(failed.some((url) => url.endsWith('.woff'))).toBe(true)
})
for (const dark of [false, true])
  for (const compact of [false, true])
    for (const locale of ['en', 'zh-CN']) {
      const pair = (dark === compact) === (locale === 'zh-CN')
      const id = [
        dark ? 'dark' : 'light',
        compact ? 'compact' : 'comfortable',
        locale,
      ].join('-')
      const smoke = id === 'dark-compact-zh-CN'
      test(
        id + (smoke ? ' @smoke' : ''),
        async ({ page, browserName }, info) => {
          expect(browserName).toBe(info.project.name)
          const record = (name: string) =>
            info.annotations.push({
              type: 'comparison',
              description: browserName + '/' + name + '-' + id + '.png',
            })
          await page.route('**/runtime-config.json', (route) =>
            route.fulfill({ json: { locale, deployment: 'cloud' } }),
          )
          await page.goto('/')
          await pinFonts(page)
          const trigger = page.getByRole('button', {
            name: locale === 'en' ? 'About Aster' : '关于 Aster',
          })
          if (dark) await page.getByTestId('theme').click()
          if (compact) await page.getByTestId('density').click()
          await expect(trigger).toHaveCSS('height', '32px')
          const scope = page.locator('[data-theme]')
          await expect(scope).toHaveAttribute(
            'data-theme',
            dark ? 'dark' : 'light',
          )
          await expect(scope).toHaveAttribute(
            'data-density',
            compact ? 'compact' : 'comfortable',
          )
          await page.mouse.move(0, 0)
          await checkFonts(page.getByRole('main'), trigger)
          const shots =
            info.project.name === 'chromium' || process.env.MATRIX === 'full'
          if (shots && (pair || process.env.MATRIX === 'full')) {
            await expect(page.getByRole('main')).toHaveScreenshot(
              'shell-' + id + '.png',
            )
            record('shell')
          }
          if (smoke || id === 'light-comfortable-en') {
            const button = page.getByTestId('theme')
            const resting = await button.evaluate(
              (el) => getComputedStyle(el).backgroundColor,
            )
            await button.hover()
            await expect(button).not.toHaveCSS('background-color', resting)
            await page.mouse.move(0, 0)
            await expect(button).toHaveCSS('background-color', resting)
          }
          await trigger.click()
          const dialog = page.getByRole('dialog')
          await expect(dialog).toBeVisible()
          await expect(
            scope.locator('[data-overlay-host] [role=dialog]'),
          ).toHaveCount(1)
          await expect(dialog.getByRole('button')).toHaveCSS('height', '32px')
          await page.mouse.move(0, 0)
          await checkFonts(dialog, dialog.getByRole('button'))
          if (shots) {
            await expect(dialog).toHaveScreenshot('dialog-' + id + '.png')
            record('dialog')
          }
          if (smoke) {
            await page.route('**/test-axe.js', (route) =>
              route.fulfill({
                contentType: 'text/javascript',
                body: axe.source,
              }),
            )
            await page.addScriptTag({ url: '/test-axe.js' })
            const errors = await page.evaluate(async () =>
              (
                await (window as typeof window & { axe: typeof axe }).axe.run()
              ).violations.map((v) => v.id),
            )
            expect(errors).toEqual([])
          }
          await page.keyboard.press('Escape')
          await expect(dialog).toBeHidden()
          await expect(trigger).toBeFocused()
        },
      )
    }

const storyTest = test.extend<{ storybook: string }>({
  storybook: async ({ page }, provide, info) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const port = 4200 + info.parallelIndex
    const server = await preview({
      configFile: false,
      root: 'apps/storybook',
      build: { outDir: 'storybook-static' },
      preview: {
        host: '127.0.0.1',
        port,
        strictPort: true,
      },
    })
    try {
      await provide('http://127.0.0.1:' + String(port))
    } finally {
      await server.close()
    }
  },
})
storyTest('component interactions', async ({ page, storybook }) => {
  async function open(story: string, width = 800) {
    await page.setViewportSize({ width, height: 520 })
    await page.goto(
      storybook + '/iframe.html?viewMode=story&embed=true&id=ui-' + story,
    )
    await page.locator('#storybook-root [data-theme]').first().waitFor()
  }
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  async function edge(target: Locator) {
    await expect(target).toBeVisible()
    const rect = await target.boundingBox()
    expect(rect?.width).toBeGreaterThanOrEqual(24)
    expect(rect?.height).toBeGreaterThanOrEqual(24)
    await target.click({ position: { x: 1, y: 12 } })
  }
  for (const [story, role, last] of [
    ['menu', 'menu', '删除事项'],
    ['popover', 'dialog', '重置筛选'],
  ] as const) {
    for (const mode of ['initially-open', 'controlled-open']) {
      await open(story + '--' + mode, 170)
      const popup = page.getByRole(role)
      await expect(popup).toBeVisible()
      await expect(popup).toBeInViewport({ ratio: 1 })
      expect(
        await popup.evaluate((el) => {
          const trigger = document.querySelector('button[aria-expanded="true"]')
          const scope = trigger?.closest(
            '[data-theme="dark"][data-density="compact"]',
          )
          return Boolean(
            scope &&
            el.closest('[data-overlay-host]') ===
              scope.querySelector(':scope > [data-overlay-host]') &&
            el.closest('[lang]') === trigger?.closest('[lang]') &&
            el.closest('[lang]')?.getAttribute('lang') === 'zh-CN' &&
            el.scrollHeight > el.clientHeight,
          )
        }),
      ).toBe(true)
      if (role === 'dialog') await expect(button('应用筛选')).toBeFocused()
      else await expect(popup).toBeFocused()
      await page.keyboard.press(role === 'menu' ? 'End' : 'Tab')
      const end = popup.getByText(last, { exact: true })
      await expect(end).toBeInViewport()
      await page.keyboard.press('Escape')
      await expect(popup).toHaveCount(0)
      await expect(button(role === 'menu' ? '操作' : '筛选设置')).toBeFocused()
    }
    await open(story + '--all')
    await edge(button(role === 'menu' ? 'Item menu' : 'Display settings'))
    await expect(page.getByRole(role)).toBeVisible()
  }
  await open('menu--narrow', 170)
  const menu = page.getByRole('menu')
  await expect(menu).toBeFocused()
  const owners = 'Send project updates to owners'
  const items = menu.getByRole('menuitem')
  await expect(items.first()).toHaveText(
    'Send project updates to everyoneControl+Shift+Enter',
  )
  await expect(items.last()).toHaveText(owners)
  expect(
    await menu.evaluate((el) => {
      const rows = Array.from(el.querySelectorAll('[role=group] > *'))
      return (
        rows.length === 3 &&
        el.scrollWidth <= el.clientWidth &&
        rows.every((row, index) => {
          const rect = row.getBoundingClientRect()
          const next = rows[index + 1]
          return (
            rect.height > (index === 0 ? 28 : 32) &&
            (!next || rect.bottom <= next.getBoundingClientRect().top) &&
            [row, ...row.children].every(
              (part) =>
                part.scrollHeight <= part.clientHeight &&
                part.scrollWidth <= part.clientWidth,
            )
          )
        })
      )
    }),
  ).toBe(true)
  await page.keyboard.press('End')
  await expect(items.last()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText(owners)
  await open('tabs--short-label')
  const short = page.getByRole('tab', { name: 'X', exact: true })
  await expect(short).toHaveAttribute('aria-selected', 'false')
  await expect(short).toHaveCSS('justify-content', 'center')
  await edge(short)
  await expect(short).toHaveAttribute('aria-selected', 'true')
  expect(
    await short.evaluate((el) => {
      const bar = getComputedStyle(el, '::after')
      const probe = document.createElement('span')
      probe.style.color = 'var(--selected-foreground)'
      el.append(probe)
      const expected = getComputedStyle(probe).color
      probe.remove()
      return bar.height === '2px' && bar.backgroundColor === expected
    }),
  ).toBe(true)
  await open('checkbox--all')
  const check = page.getByRole('checkbox', { name: 'Select row 1' })
  await edge(check)
  await expect(check).toBeChecked()
  await open('iconbutton--all')
  const icon = button('Copy link')
  await edge(icon)
  await expect(icon).toHaveAttribute('aria-pressed', 'true')
  await expect(icon.locator('span').first()).toHaveCSS(
    'border-top-width',
    '2px',
  )
  await open('tag--all', 420)
  const name = 'Release readiness checklist for milestone Q4'
  const label = button(name)
  await expect(label).toBeVisible()
  expect(
    await label
      .locator('span')
      .evaluate(
        (el) =>
          el.scrollWidth > el.clientWidth &&
          getComputedStyle(el).textOverflow === 'ellipsis',
      ),
  ).toBe(true)
  await label.hover({ position: { x: 1, y: 12 } })
  const hint = page.getByRole('tooltip')
  await expect(hint).toHaveText(name)
  await expect(hint).toBeInViewport({ ratio: 1 })
  expect(
    await hint.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
    ),
  ).toBe(true)
  await edge(button('Remove ' + name))
  await expect(label).toHaveCount(0)
  await open('tag--on-card')
  await expect(page.getByRole('main').locator(':scope > div')).toHaveCSS(
    'background-color',
    'rgb(255, 255, 255)',
  )
  for (const action of [label, button('Remove ' + name)]) {
    await page.keyboard.press('Tab')
    await expect(action).toBeFocused()
    await expect(action).toHaveCSS('outline-style', 'solid')
    expect(
      await action.evaluate((el) => {
        const face = el.parentElement?.getBoundingClientRect()
        const hit = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        const inset =
          -parseFloat(style.outlineOffset) - parseFloat(style.outlineWidth)
        return (
          face?.height === 22 &&
          hit.height === 24 &&
          hit.width >= 24 &&
          style.outlineWidth === '2px' &&
          style.outlineColor === style.color &&
          hit.top + inset >= face.top &&
          hit.bottom - inset <= face.bottom &&
          hit.left + inset >= face.left &&
          hit.right - inset <= face.right
        )
      }),
    ).toBe(true)
  }
  await page.route('**/broken-avatar.png', (route) => route.abort('failed'))
  const failed = page.waitForEvent(
    'requestfailed',
    (request) =>
      request.resourceType() === 'image' &&
      request.url().endsWith('/broken-avatar.png'),
  )
  await open('avatar--all')
  expect((await failed).failure()).toBeTruthy()
  for (const [person, initial] of [
    ['Maya Patel', 'M'],
    ['周明远', '周'],
  ] as const) {
    const avatar = page.getByRole('img', { name: person, exact: true })
    await expect(avatar).toHaveText(initial)
    await expect(avatar.locator('img')).toHaveCount(0)
  }
  await expect(page.getByText('+123', { exact: true })).toHaveCount(2)
  for (const chip of await page.getByText('+123', { exact: true }).all())
    expect(
      await chip.evaluate(
        (el) =>
          el.parentElement !== null &&
          el.parentElement.clientWidth >= el.scrollWidth,
      ),
    ).toBe(true)
  await open('spinner--all')
  const status = page.getByRole('status', { name: 'Loading small preview' })
  await expect(status).toBeVisible()
  expect(
    await status.evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0)
  await page.clock.install()
  await open('iconbutton--hint-delay')
  await page.clock.pauseAt(new Date(Date.now() + 10000))
  await button('Pin view').hover()
  await page.clock.runFor(500)
  await expect(hint).toHaveCount(0)
  await button('Follow item').hover()
  await page.clock.runFor(500)
  await expect(hint).toHaveText('Follow item')
})

for (const name of [
  'colors',
  'options',
  'avatars',
  'work-items',
  'typography',
  'surfaces',
  'icons',
]) {
  storyTest(
    'foundation-' + name,
    async ({ page, browserName, storybook }, info) => {
      await page.goto(
        storybook + '/iframe.html?viewMode=story&id=ui-foundation--' + name,
      )
      const gallery = page.locator('#storybook-root')
      await expect(
        gallery.locator('[data-theme="light"][data-density="comfortable"]'),
      ).toBeVisible()
      await expect(
        gallery.locator('[data-theme="dark"][data-density="compact"]'),
      ).toBeVisible()
      await pinFonts(page)
      await checkFonts(gallery, gallery.getByRole('heading').first())
      const file = 'foundation-' + name + '.png'
      await expect(gallery).toHaveScreenshot(file, {
        maxDiffPixels: 0,
        threshold: 0,
      })
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    },
  )
}

async function checkGrid(page: Page, grid: Locator, name: string) {
  const headers = grid.getByRole('columnheader')
  const title = headers.nth(1)
  const first = grid.getByRole('row').nth(1)
  const key = async (key: string) => page.keyboard.press(key)
  if (name === 'grid-tree-light-compact-en') {
    const origins = await grid.locator('tbody th').evaluateAll((cells) =>
      cells.slice(0, 5).map((cell) => {
        const range = document.createRange()
        const text = cell.lastElementChild?.lastElementChild
        if (!text) throw Error('Missing title')
        range.selectNodeContents(text)
        return range.getBoundingClientRect().left
      }),
    )
    expect.soft(origins[4]).toBe(origins[1])
    expect.soft(origins[2]).toBe(Number(origins[1]) + 20)
    const sibling = grid.locator('[aria-rowindex="6"]')
    expect.soft(await sibling.getAttribute('aria-posinset')).toBe('2')
    expect.soft(await sibling.getAttribute('aria-setsize')).toBe('2')
  }
  if (name === 'grid-grouped-dark-compact-en') {
    await expect(title).toHaveAttribute('aria-sort', 'descending')
    await expect(title.locator('svg.lucide-chevron-down')).toBeVisible()
    await grid.focus()
    await key('End')
    await key('ArrowDown')
    await key('End')
    await expect
      .poll(() => grid.evaluate((e) => e.scrollLeft))
      .toBeGreaterThan(0)
    await key('ArrowUp')
    await expect(first.getByRole('button')).toBeInViewport()
    await key('End')
    await expect(first.getByRole('button')).toBeInViewport()
  }
  if (name === 'grid-empty-light-compact-en') {
    await expect(headers.first()).toHaveAccessibleName('Select')
    await expect(headers.first().locator('svg')).toBeVisible()
  }
  if (name === 'grid-work-items-light-compact-en') {
    await expect(first.getByRole('rowheader')).toHaveText(
      'Prepare the release plan',
    )
    await expect(title).toHaveAttribute('aria-sort', 'ascending')
    await expect(title.locator('svg.lucide-arrow-up')).toBeVisible()
    await expect(headers.nth(2)).not.toHaveAttribute('aria-sort')
    await expect(
      headers.nth(2).locator('svg.lucide-arrow-up,svg.lucide-chevron-down'),
    ).toHaveCount(0)
    await grid.evaluate((e) => {
      e.scrollLeft = 1000
    })
    await expect(headers.nth(2)).toHaveAttribute('aria-colindex', '6')
    await grid.evaluate((e) => {
      e.scrollLeft = 0
    })
    await expect(headers.nth(2)).toHaveAttribute('aria-colindex', '3')
    await grid.focus()
    await key('ArrowUp')
    await key('ArrowRight')
    await key('Enter')
    await expect(grid.page().getByRole('menu')).toBeVisible()
    await key('Escape')
    await expect(grid).toBeFocused()
    await expect(grid).toHaveAttribute(
      'aria-activedescendant',
      (await title.getAttribute('id')) ?? '',
    )
  }
  if (name === 'grid-work-items-light-comfortable-en') {
    await page.addStyleTag({ content: 'html {font-size:20px}' })
    await expect(title).toHaveCSS('height', '44px')
    await grid.focus()
    await key('Control+End')
    const last = grid.locator('[aria-rowindex="10001"]')
    await expect(last).toBeInViewport({ ratio: 0.1 })
    await expect
      .poll(() =>
        last.evaluate(
          (e) =>
            e.getBoundingClientRect().bottom -
            Number(e.closest('table')?.getBoundingClientRect().bottom),
        ),
      )
      .toBe(-1)
    await expect.poll(() => grid.evaluate((e) => e.scrollHeight)).toBe(500045)
    await key('Control+Home')
    await expect(grid).toHaveAttribute(
      'aria-activedescendant',
      (await headers.first().getAttribute('id')) ?? '',
    )
    await expect.poll(() => grid.evaluate((e) => e.scrollTop)).toBe(0)
  }
  if (name === 'grid-work-items-dark-compact-en') {
    await page.setViewportSize({ width: 600, height: 700 })
    await grid.focus()
    await key('F2')
    for (let i = 0; i < 9; i++) await key('Shift+ArrowRight')
    await key('Enter')
    await key('ArrowRight')
    await key('ArrowRight')
    for (const width of [600, 360]) {
      await page.setViewportSize({ width, height: 700 })
      await expect
        .poll(() =>
          title.evaluate(
            (e) =>
              Number(e.closest('table')?.getBoundingClientRect().right) -
              e.getBoundingClientRect().right,
          ),
        )
        .toBeGreaterThanOrEqual(96)
      await expect(headers.nth(2)).toBeInViewport()
      await expect
        .poll(() =>
          headers.evaluateAll((cells) => {
            const frozen = cells[1]?.getBoundingClientRect()
            const status = cells[2]?.getBoundingClientRect()
            if (!status || !frozen) return 0
            return (
              Math.min(innerWidth, status.right) -
              Math.max(frozen.right, status.left)
            )
          }),
        )
        .toBeGreaterThan(0)
    }
  }
  if (name === 'grid-work-items-dark-comfortable-en') {
    await grid.focus()
    await key('Control+End')
    const last = grid.locator('thead [aria-colindex="31"]')
    await expect(last).toBeInViewport()
    await grid.evaluate((e) => {
      e.scrollLeft = 0
    })
    await expect(last).not.toBeInViewport()
    await key('F2')
    const handle = last.getByRole('separator')
    await expect(handle).toBeFocused()
    await expect(handle).toBeInViewport()
    await key('Shift+ArrowRight')
    await expect(handle).toHaveAttribute('aria-valuenow', '204')
    await expect(handle).toBeInViewport()
    await key('Enter')
    await expect(grid).toBeFocused()
    await handle.hover()
    await page.mouse.down()
    await page.mouse.move(500, 120)
    await key('Escape')
    await page.mouse.up()
    await expect(handle).toHaveAttribute('aria-valuenow', '204')
    await expect(grid).toBeFocused()
  }
  if (name === 'grid-work-items-dark-comfortable-zh-CN') {
    await grid.focus()
    await key('Control+End')
    const last = grid.locator('[aria-rowindex="10001"]')
    const number = last.getByText('10,000', { exact: true })
    await expect(number).toBeVisible()
    expect
      .soft(await number.evaluate((e) => e.scrollWidth <= e.clientWidth))
      .toBe(true)
    await key('Home')
    await key('ArrowRight')
    await key('F2')
    for (let i = 0; i < 6; i++) await key('Shift+ArrowLeft')
    await key('Enter')
    const value = last.getByRole('rowheader')
    await expect(page.getByRole('tooltip')).toHaveText(await value.innerText())
    await key('ArrowLeft')
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await value.hover()
    await expect(page.getByRole('tooltip')).toHaveText(await value.innerText())
  }
}
for (const story of ['work-items', 'grouped', 'tree', 'loading', 'empty'])
  for (const theme of ['light', 'dark'])
    for (const density of ['compact', 'comfortable'])
      for (const locale of ['en', 'zh-CN']) {
        const name = ['grid', story, theme, density, locale].join('-')
        storyTest(name, async ({ page, browserName, storybook }, info) => {
          const args =
            'theme:' + theme + ';density:' + density + ';locale:' + locale
          await page.goto(
            storybook +
              '/iframe.html?viewMode=story&embed=true&id=ui-grid--' +
              story +
              '&args=' +
              args,
          )
          const root = page.locator('#storybook-root')
          const grid = root.getByRole(story === 'tree' ? 'treegrid' : 'grid')
          await expect(root.locator('[data-theme]')).toHaveAttribute(
            'data-theme',
            theme,
          )
          await expect(root.locator('[data-density]')).toHaveAttribute(
            'data-density',
            density,
          )
          await expect(root.locator('[lang]')).toHaveAttribute('lang', locale)
          await expect(grid.getByRole('columnheader').nth(1)).toBeVisible()
          if (story !== 'empty') {
            const first = grid.getByRole('row').nth(1)
            await expect(first.getByRole('gridcell').first()).toHaveAttribute(
              'aria-colindex',
              '1',
            )
          }
          if (story === 'loading') {
            await grid.evaluate(
              (element, offset) => {
                element.scrollTop = offset
              },
              45 * (density === 'compact' ? 32 : 40),
            )
            await expect(grid.locator('[aria-rowindex="52"]')).toHaveAttribute(
              'aria-busy',
              'true',
            )
          }
          if (story === 'loading') {
            const skeleton = grid.locator(
              '[aria-rowindex="52"] [aria-colindex="2"] > [aria-hidden="true"]',
            )
            await expect(skeleton).toBeVisible()
            await expect(skeleton).toHaveCSS('height', '16px')
          }
          await pinFonts(page)
          await checkFonts(root, grid)
          await page.mouse.move(0, 0)
          const file = name + '.png'
          await expect(grid).toHaveScreenshot(file, {
            maxDiffPixels: 0,
            threshold: 0,
          })
          info.annotations.push({
            type: 'comparison',
            description: browserName + '/' + file,
          })
          if (story !== 'work-items') {
            await checkGrid(page, grid, name)
            return
          }
          await grid.focus()
          await page.keyboard.press('Space')
          await expect(grid.getByRole('row').nth(1)).toHaveAttribute(
            'aria-selected',
            'true',
          )
          const handle = grid.getByRole('separator').first()
          await page.keyboard.press('F2')
          await expect(handle).toBeFocused()
          await page.keyboard.press('ArrowRight')
          await expect(handle).toHaveAttribute('aria-valuenow', '308')
          await page.keyboard.press('Escape')
          await expect(grid).toBeFocused()
          await handle.hover()
          await page.mouse.down()
          const box = await handle.boundingBox()
          if (!box) throw Error('Missing resize target')
          await page.mouse.move(
            box.x + box.width / 2 + 40,
            box.y + box.height / 2,
          )
          await expect(handle).toHaveAttribute('aria-valuenow', '348')
          await page.mouse.up()
          await expect(handle).toHaveAttribute('aria-valuenow', '348')
          await grid.focus()
          await page.keyboard.press('Control+End')
          const last = grid.locator(
            '[aria-rowindex="10001"] [aria-colindex="31"]',
          )
          await expect(last).toBeInViewport()
          await grid.hover()
          await page.mouse.wheel(-5000, -2000)
          await expect(last).not.toBeInViewport()
          await expect(last).toBeAttached()
          await expect(grid).toHaveAttribute(
            'aria-activedescendant',
            (await last.getAttribute('id')) ?? '',
          )
          await page.mouse.wheel(5000, 2000)
          await expect(last).toBeInViewport()
          await page.keyboard.press('Control+Home')
          await page.keyboard.press('ArrowDown')
          await expect.poll(() => grid.evaluate((e) => e.scrollLeft)).toBe(0)
          await checkGrid(page, grid, name)
        })
      }
