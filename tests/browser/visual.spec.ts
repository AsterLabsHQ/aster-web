import { openedSheet } from './opened-pictures'
import { activeFocus } from './active-focus'
import {
  followList,
  editWhileOpen,
  reorderOpen,
  openList,
  keepReading,
  chartFocus,
} from './opened'
import { composerFlows, composerPictures, composerPicture } from './composer'
import { entryFlows, entryPicture, entryPictures } from './entry'
import { workItemFlows, workItemPictures, workItemPicture } from './work-items'
import { markdownFlows, markdownPictures, markdownPicture } from './markdown'
import { activityFlows, activityPictures, activityPicture } from './activity'
import { confirmFlows, confirmPictures, confirmPicture } from './confirm-dialog'
import { agentFlows, agentPictures, agentPicture } from './agent-run'
import { boardFlows, boardPictures, boardPicture, boardTouch } from './board'
import { workflowFlows, workflowPictures, workflowPicture } from './workflow'
import { appFlows, appPictures, appPicture, shellSheet } from './app-shell'
import { choiceFlows, choicePictures, choicePicture } from './choice'
import { toastFlows, toastPictures, toastPicture } from './toast'
import {
  drawerFlows,
  drawerPictures,
  drawerPicture,
  scrollDrawer,
} from './drawer'
import { viewFlows, viewPictures, picture } from './view-query'
import {
  formFlows,
  formStories,
  openForm,
  prepareForm,
  type FormState,
} from './form-parts'
import { member, setLook, signedIn } from './session'
import { preview } from 'vite'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import axe from 'axe-core'
import {
  checkDependencies,
  dependencyStory,
  prepareDependencies,
} from './timeline-dependencies'
import {
  checkDragging,
  checkPicking,
  checkProposals,
  checkScrolling,
  prepareSchedule,
  scheduleStory,
} from './timeline-schedule'
import {
  checkLinkDrag,
  checkLinkMenu,
  checkLinkPicker,
  checkLinkRefusal,
  checkLinkScroll,
  linkingStory,
  prepareLinking,
} from './timeline-linking'
import { checkEditing, expectActive } from './grid-editing'
import {
  checkTransfers,
  checkClipboardInput,
  checkLatePaste,
  checkSingleFill,
  checkPasteCancellation,
  checkResolving,
  checkFilling,
  prepareClipboard,
} from './grid-clipboard'
import { checkCopy, checkRanges, prepareRange } from './grid-ranges'
import {
  checkHeader,
  checkSlot,
  checkTreeSlot,
  checkWideSlot,
  checkRowRange,
  checkUnloaded,
  checkLateRows,
  checkNewResult,
  checkBulkKeys,
  checkBulkMenu,
  checkBusy,
  checkTimelineBulk,
  prepareBulk,
} from './grid-bulk'
import { checkDateRange, prepareDateRange } from './grid-dates'
import {
  checkOptionPickers,
  checkPersonPickers,
  preparePickerState,
} from './grid-pickers'
import { prepareGridState } from './grid-states'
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
  '\n:root{--aster-sans:"Inter Variable","Noto Sans SC",sans-serif!important;--aster-mono:"Cascadia Mono",Consolas,"Noto Sans SC",monospace!important}'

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
      const add = (owner: Element, text: string) => {
        if (!text.trim() || owner.getClientRects().length === 0) return
        const weight = getComputedStyle(owner).fontWeight
        const chars = weights.get(weight) ?? new Set<string>()
        for (const char of text.trim())
          if (!/[\n\r\t]/.test(char)) chars.add(char)
        weights.set(weight, chars)
      }
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        if (node.parentElement) add(node.parentElement, node.textContent ?? '')
      for (const control of element.querySelectorAll<
        HTMLInputElement | HTMLTextAreaElement
      >('textarea, input:not([type="checkbox"], [type="hidden"])'))
        add(control, control.value || control.placeholder)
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
      // WebKit can mark a face unloaded again right after its load resolves, so load until every face stays loaded.
      // Only the faces that the visible text needs count: WebKit can also ask for another weight and drop it at once.
      do {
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
      } while (loads.some(({ face }) => face.status !== 'loaded'))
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
  await signedIn(page)
  await page.goto('/')
  await page.getByRole('main').getByRole('link').first().waitFor()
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
          await signedIn(page)
          await page.goto('/s/design/p/apollo')
          await expect(
            page.getByRole('main').getByRole('listitem'),
          ).toHaveCount(2)
          await pinFonts(page)
          await setLook(page, { dark, compact })
          const trigger = page.getByRole('button', { name: member.name })
          const scope = page.locator('[data-theme]').first()
          await expect(scope).toHaveAttribute(
            'data-theme',
            dark ? 'dark' : 'light',
          )
          await expect(scope).toHaveAttribute(
            'data-density',
            compact ? 'compact' : 'comfortable',
          )
          await page.mouse.move(0, 0)
          await checkFonts(
            page.getByRole('main'),
            page.getByRole('heading', { level: 1 }),
          )
          const shots =
            info.project.name === 'chromium' || process.env.MATRIX === 'full'
          if (shots && (pair || process.env.MATRIX === 'full')) {
            // A click leaves the focus without its ring.
            await page.getByRole('heading', { level: 1 }).click()
            await page.mouse.move(0, 0)
            await expect(page).toHaveScreenshot('shell-' + id + '.png')
            record('shell')
          }
          await trigger.click()
          const menu = page.getByRole('menu')
          await expect(menu).toBeVisible()
          await expect(
            scope.locator('[data-overlay-host] [role=menu]'),
          ).toHaveCount(1)
          await page.mouse.move(0, 0)
          await checkFonts(menu, menu.getByRole('menuitem'))
          if (shots) {
            await expect(menu).toHaveScreenshot('account-' + id + '.png')
            record('account')
          }
          if (smoke) {
            await page.route('**/test-axe.js', (route) =>
              route.fulfill({
                contentType: 'text/javascript',
                body: axe.source,
              }),
            )
            await page.addScriptTag({ url: '/test-axe.js' })
            const errors = async (include: string) =>
              page.evaluate(
                async (selector) =>
                  (
                    await (
                      window as typeof window & { axe: typeof axe }
                    ).axe.run(
                      // The edge of the sidebar belongs to no landmark.
                      { include: selector, exclude: '[role=separator]' },
                    )
                  ).violations.map((v) => v.id),
                include,
              )
            // Neither does a menu.
            expect(
              (await errors('[role=menu]')).filter((id) => id !== 'region'),
            ).toEqual([])
            await page.keyboard.press('Escape')
            await expect(menu).toBeHidden()
            expect(await errors('body')).toEqual([])
          } else await page.keyboard.press('Escape')
          await expect(menu).toBeHidden()
          await expect(trigger).toBeFocused()
        },
      )
    }

const storyTest = test.extend<
  { storyViewport: undefined },
  { storybook: string }
>({
  storyViewport: [
    async ({ page }, provide) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await provide(undefined)
    },
    { auto: true },
  ],
  storybook: [
    async ({ browserName: _browserName }, provide) => {
      const server = await preview({
        configFile: false,
        root: 'apps/storybook',
        build: { outDir: 'storybook-static' },
        preview: {
          host: '127.0.0.1',
          port: 0,
          strictPort: true,
        },
      })
      try {
        const url = server.resolvedUrls?.local[0]
        if (url === undefined) throw Error('Missing Storybook preview URL')
        await provide(new URL(url).origin)
      } finally {
        await server.close()
      }
    },
    { scope: 'worker' },
  ],
})
for (const [name, check] of Object.entries(activeFocus)) {
  storyTest(name + ' active focus @smoke', async ({ page, storybook }) =>
    check(page, storybook),
  )
}
for (const view of ['grid', 'timeline'] as const) {
  storyTest(view + ' opened active @smoke', async ({ page, storybook }) =>
    keepReading(page, storybook, view),
  )
  storyTest(view + ' opened @smoke', async ({ page, storybook }) =>
    followList(page, storybook, view),
  )
}
storyTest('timeline opened mode @smoke', async ({ page, storybook }) =>
  chartFocus(page, storybook),
)
storyTest('grid opened editing @smoke', async ({ page, storybook }) =>
  editWhileOpen(page, storybook),
)
storyTest('grid opened reorder @smoke', async ({ page, storybook }) =>
  reorderOpen(page, storybook),
)
storyTest('board touch @smoke', async ({ page, storybook }) => {
  await boardTouch(page, storybook)
})
for (const [name, run] of Object.entries(boardFlows)) {
  storyTest('board ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook, settleScroll)
  })
}
for (const [name, run] of Object.entries(confirmFlows)) {
  storyTest('confirm ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(activityFlows)) {
  storyTest('activity ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(markdownFlows)) {
  storyTest('markdown ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(composerFlows)) {
  storyTest('composer ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(workItemFlows)) {
  storyTest('work-items ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(entryFlows)) {
  storyTest('entry ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(agentFlows)) {
  storyTest('agent ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(workflowFlows)) {
  storyTest('workflow ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(viewFlows)) {
  storyTest('view ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(appFlows)) {
  storyTest('app shell ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(choiceFlows)) {
  storyTest('choice ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(formFlows)) {
  storyTest('form ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(drawerFlows)) {
  storyTest('drawer ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [name, run] of Object.entries(toastFlows)) {
  storyTest('toast ' + name + ' @smoke', async ({ page, storybook }) => {
    await run(page, storybook)
  })
}
for (const [theme, density, locale] of [
  ['light', 'comfortable', 'zh-CN'],
  ['dark', 'compact', 'en'],
] as const) {
  function registerPictures<State extends string>(
    subject: string,
    states: readonly State[],
    prepare: (
      page: Page,
      storybook: string,
      state: State,
      theme: string,
      density: string,
      locale: string,
    ) => Promise<Locator>,
    afterFonts?: (page: Page, state: State) => Promise<void>,
  ) {
    for (const state of states) {
      const name = [subject, state, theme, density, locale].join('-')
      storyTest(name, async ({ page, storybook, browserName }, info) => {
        const scope = await prepare(
          page,
          storybook,
          state,
          theme,
          density,
          locale,
        )
        await pinFonts(page)
        await checkFonts(scope, scope)
        await afterFonts?.(page, state)
        const file = name + '.png'
        const target =
          subject === 'app-shell' && state === 'states'
            ? await shellSheet(page)
            : page
        await expect(target).toHaveScreenshot(file, {
          maxDiffPixels: 0,
          threshold: 0,
        })
        info.annotations.push({
          type: 'comparison',
          description: browserName + '/' + file,
        })
      })
    }
  }
  for (const view of ['grid', 'board', 'timeline'] as const) {
    const name = [view, 'opened', theme, density, locale].join('-')
    storyTest(name, async ({ page, storybook, browserName }, info) => {
      if (view === 'grid')
        await page.setViewportSize({ width: 600, height: 800 })
      const scope = await openForm(
        page,
        storybook,
        view + '--opened',
        theme,
        density,
        locale,
      )
      await expect(scope).toBeVisible()
      await pinFonts(page)
      await checkFonts(scope, scope)
      if (view === 'timeline') {
        const strip = page.getByTestId('grid-horizontal-strip')
        await strip.evaluate((el) => {
          el.scrollLeft = el.scrollWidth
        })
        await settleScroll(strip)
        await expect(scope.locator('tr[aria-current=true]')).toHaveCount(2)
      }
      const sheet = view === 'timeline' ? scope : await openedSheet(page, view)
      const file = name + '.png'
      await expect(sheet).toHaveScreenshot(file, {
        maxDiffPixels: 0,
        threshold: 0,
      })
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
  registerPictures('board', boardPictures, boardPicture)
  registerPictures('confirm', confirmPictures, confirmPicture)
  registerPictures('activity', activityPictures, activityPicture)
  registerPictures('markdown', markdownPictures, markdownPicture)
  registerPictures('composer', composerPictures, composerPicture)
  registerPictures('work-items', workItemPictures, workItemPicture)
  registerPictures('entry', entryPictures, entryPicture)
  registerPictures('agent', agentPictures, agentPicture)
  registerPictures('workflow', workflowPictures, workflowPicture)
  registerPictures('app-shell', appPictures, appPicture)
  registerPictures('choice', choicePictures, choicePicture)
  registerPictures('toast', toastPictures, toastPicture)
  registerPictures(
    'drawer',
    theme === 'light' ? [...drawerPictures, 'keyboard'] : drawerPictures,
    drawerPicture,
    async (page, state) => {
      if (state === 'scrolled') await scrollDrawer(page)
    },
  )
  registerPictures('view', viewPictures, picture)
  for (const state of Object.keys(formStories) as FormState[]) {
    const name = ['form', state, theme, density, locale].join('-')
    storyTest(name, async ({ page, storybook, browserName }, info) => {
      await page.setViewportSize({
        width:
          state === 'sheet' || state === 'two'
            ? 928
            : ['options', 'select', 'people', 'searching'].includes(state)
              ? 416
              : 612,
        height: state === 'details' || state === 'sheet' ? 800 : 640,
      })
      const scope = await openForm(
        page,
        storybook,
        formStories[state],
        theme,
        density,
        locale,
      )
      await pinFonts(page)
      await checkFonts(scope, scope)
      await prepareForm(page, state, locale)
      const file = name + '.png'
      await expect(scope).toHaveScreenshot(file, {
        maxDiffPixels: 0,
        threshold: 0,
      })
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
}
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
    ['menu', 'menu', '删除工作项'],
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

async function assertUnzoomedViewport(page: Page) {
  const expectedWidth = page.viewportSize()?.width
  if (expectedWidth === undefined) throw Error('Missing viewport width')
  const actualWidth = await page.evaluate(() => window.innerWidth)
  expect(actualWidth).toBe(expectedWidth)
}

type TrackedDragElement = HTMLElement & { __lastPid?: number | undefined }

async function observeNextPointerId(handle: Locator) {
  await handle.evaluate((el) => {
    if (!(el instanceof HTMLElement)) throw Error('Expected HTMLElement')
    const tracked: TrackedDragElement = el
    tracked.__lastPid = undefined
    el.addEventListener(
      'pointerdown',
      (event) => {
        tracked.__lastPid = event.pointerId
      },
      { once: true, capture: true },
    )
  })
}

async function readReleasedDragState(handle: Locator) {
  return handle.evaluate((el) => {
    if (!(el instanceof HTMLElement)) throw Error('Expected HTMLElement')
    const tracked: TrackedDragElement = el
    const pid = tracked.__lastPid
    return {
      hasPid: typeof pid === 'number',
      hasCapture: typeof pid === 'number' ? el.hasPointerCapture(pid) : true,
      selection: window.getSelection()?.toString() ?? '',
    }
  })
}

async function performVerifiedDrag(
  page: Page,
  handle: Locator,
  deltaX: number,
  expectedValueNow: string,
  expectedEndFocus: Locator,
) {
  const box = await handle.boundingBox()
  if (!box) throw Error('Missing drag handle bounding box')
  await observeNextPointerId(handle)
  const startX = box.x + box.width / 2
  const startY = box.y + box.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await expect(handle).toBeFocused()
  await page.mouse.move(startX + deltaX, startY)
  await expect(handle).toHaveAttribute('aria-valuenow', expectedValueNow)
  await page.mouse.up()
  await expect(handle).toHaveAttribute('aria-valuenow', expectedValueNow)
  await expect(expectedEndFocus).toBeFocused()
  expect(await readReleasedDragState(handle)).toEqual({
    hasPid: true,
    hasCapture: false,
    selection: '',
  })
}

async function checkGrid(page: Page, grid: Locator, name: string) {
  await assertUnzoomedViewport(page)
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
    const cell = first.getByRole('rowheader')
    const link = cell.getByRole('button', { name: 'Prepare the release plan' })
    const opened = page.getByText('Opened Prepare the release plan', {
      exact: true,
    })
    await expect(cell).toHaveAttribute('aria-readonly', 'true')
    const blank = await cell.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      const x =
        rect.right - parseFloat(getComputedStyle(element).paddingRight) / 2
      const y = rect.top + rect.height / 2
      if (document.elementFromPoint(x, y) !== element)
        throw Error('Missing title padding')
      return { x, y }
    })
    await page.mouse.click(blank.x, blank.y)
    await expect(grid).toBeFocused()
    await expect(grid).toHaveAttribute(
      'aria-activedescendant',
      await cell.evaluate((el) => el.id),
    )
    await expect(opened).toHaveCount(0)
    await link.hover()
    await page.mouse.down()
    try {
      await expect(opened).toHaveCount(0)
    } finally {
      await page.mouse.up()
    }
    await expect(opened).toBeVisible()
    await key('Shift+ArrowRight')
    await expect(first).toHaveAttribute('aria-expanded', 'true')
    await expect(first.locator('[aria-colindex="3"]')).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await key('Shift+ArrowLeft')
    await expect(first).toHaveAttribute('aria-expanded', 'true')
  }
  if (name === 'grid-grouped-dark-compact-en') {
    await expect(title).toHaveAttribute('aria-sort', 'descending')
    await expect(title.locator('svg.lucide-arrow-up')).toBeVisible()
    await expect(title.locator('svg.lucide-chevron-down')).toHaveCount(0)
    await expect(title.locator('[data-grid-sort]')).toHaveCSS(
      'rotate',
      '180deg',
    )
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
    await expect(headers.first()).toHaveAccessibleName('Select all rows')
    const selectAll = headers
      .first()
      .getByRole('checkbox', { name: 'Select all rows' })
    await expect(selectAll).toBeDisabled()
    await grid.press('Space')
    await expect(selectAll).not.toBeChecked()
  }
  if (name === 'grid-work-items-light-compact-en') {
    await expect(first.getByRole('rowheader')).toHaveText(
      'Prepare the release plan',
    )
    await expect(title).toHaveAttribute('aria-sort', 'ascending')
    await expect(title.locator('svg.lucide-arrow-up')).toBeVisible()
    await expect(title.locator('[data-grid-sort]')).toHaveCSS('rotate', 'none')
    await expect(headers.nth(2)).not.toHaveAttribute('aria-sort')
    await expect(
      headers.nth(2).locator('svg.lucide-arrow-up,svg.lucide-chevron-down'),
    ).toHaveCount(0)
    await page.mouse.move(0, 0)
    const menuTrigger = title.locator('[data-grid-menu-trigger]')
    await expect(menuTrigger).toHaveCSS('opacity', '0')
    await title.hover()
    await expect(menuTrigger).toHaveCSS('opacity', '1')
    await page.mouse.move(0, 0)
    await expect(menuTrigger).toHaveCSS('opacity', '0')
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
    await expect(title).toHaveAttribute('data-active', '')
    await expect(menuTrigger).toHaveCSS('opacity', '1')
    await key('Enter')
    await expect(grid.page().getByRole('menu')).toBeVisible()
    await expect(menuTrigger).toHaveCSS('opacity', '1')
    await key('Escape')
    await expect(grid).toBeFocused()
    await expect(grid).toHaveAttribute(
      'aria-activedescendant',
      (await title.getAttribute('id')) ?? '',
    )
    await key('ArrowDown')
    await expect(menuTrigger).toHaveCSS('opacity', '0')
    await key('Tab')
    await expect(
      page.getByRole('button', { name: 'Comfortable' }),
    ).toBeFocused()
    await key('Shift+Tab')
    await expect(grid).toBeFocused()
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
    await key('Control+Home')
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
    await key('Control+Home')
    await key('End')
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
    await key('Control+Home')
    await key('F2')
    const resize = title.getByRole('separator')
    await expect(resize).toBeFocused()
    const cell = await title.elementHandle()
    const width = () =>
      cell.evaluate((el) => el.isConnected && el.getBoundingClientRect().width)
    await key('Home')
    await expect.poll(width).toBe(180)
    await key('End')
    await expect.poll(width).toBe(560)
    await key('Enter')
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
    await key('Control+Home')
    await key('ArrowRight')
    await key('F2')
    for (let i = 0; i < 6; i++) await key('Shift+ArrowLeft')
    await key('Enter')
    await key('Control+End')
    await key('Home')
    await key('ArrowRight')
    const value = last.getByRole('rowheader')
    await expect(page.getByRole('tooltip')).toHaveText(await value.innerText())
    await key('ArrowLeft')
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await reach(page, value)
    await expect(page.getByRole('tooltip')).toHaveText(await value.innerText())
  }
  await assertUnzoomedViewport(page)
}
const clipboardStory =
  '/iframe.html?viewMode=story&embed=true&id=ui-grid--clipboard&args='
const rangesStory =
  '/iframe.html?viewMode=story&embed=true&id=ui-grid--ranges&args='
const bulkStory =
  '/iframe.html?viewMode=story&embed=true&id=ui-grid--bulk&args='
for (const [theme, density, locale] of [
  ['light', 'comfortable', 'zh-CN'],
  ['dark', 'compact', 'en'],
] as const) {
  for (const state of ['some', 'all', 'narrow', 'busy'] as const) {
    const name = ['grid-bulk', state, theme, density, locale].join('-')
    storyTest(name, async ({ page, browserName, storybook }, info) => {
      const args =
        'theme:' + theme + ';density:' + density + ';locale:' + locale
      await page.goto(storybook + bulkStory + args)
      const root = page.locator('#storybook-root')
      const scope = root.locator('[data-theme]')
      await expect(scope).toHaveAttribute('data-theme', theme)
      await expect(scope).toHaveAttribute('data-density', density)
      await expect(root.locator('[lang]')).toHaveAttribute('lang', locale)
      await pinFonts(page)
      await prepareBulk(page, state, locale)
      await checkFonts(root, scope)
      const file = name + '.png'
      await expect(scope).toHaveScreenshot(file, {
        maxDiffPixels: 0,
        threshold: 0,
      })
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
  for (const state of ['handle', 'fill', 'resolving', 'skipped'] as const) {
    const name = ['grid-clipboard', state, theme, density, locale].join('-')
    storyTest(name, async ({ page, browserName, storybook }, info) => {
      const args =
        'theme:' + theme + ';density:' + density + ';locale:' + locale
      await page.goto(storybook + clipboardStory + args)
      const root = page.locator('#storybook-root')
      const scope = root.locator('[data-theme]')
      await expect(scope).toHaveAttribute('data-theme', theme)
      await expect(scope).toHaveAttribute('data-density', density)
      await expect(root.locator('[lang]')).toHaveAttribute('lang', locale)
      await pinFonts(page)
      await prepareClipboard(page, state, locale)
      await checkFonts(root, scope)
      const file = name + '.png'
      await expect(scope).toHaveScreenshot(file, {
        maxDiffPixels: 0,
        threshold: 0,
      })
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
  for (const state of ['range', 'selected-rows'] as const) {
    const name = ['grid-ranges', state, theme, density, locale].join('-')
    storyTest(name, async ({ page, browserName, storybook }, info) => {
      const args =
        'theme:' + theme + ';density:' + density + ';locale:' + locale
      await page.goto(storybook + rangesStory + args)
      const root = page.locator('#storybook-root')
      const scope = root.locator('[data-theme]')
      await expect(scope).toHaveAttribute('data-theme', theme)
      await expect(scope).toHaveAttribute('data-density', density)
      await expect(root.locator('[lang]')).toHaveAttribute('lang', locale)
      const grid = scope.getByRole('grid')
      await pinFonts(page)
      await prepareRange(page, grid, state)
      await checkFonts(root, grid)
      const file = name + '.png'
      await expect(grid).toHaveScreenshot(file, {
        maxDiffPixels: 0,
        threshold: 0,
      })
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
  for (const state of ['both', 'ordinary', 'hover'] as const) {
    const name = ['timeline-dependencies', state, theme, density, locale].join(
      '-',
    )
    storyTest(name, async ({ page, browserName, storybook }, info) => {
      await page.goto(dependencyStory(storybook, theme, density, locale))
      const root = page.locator('#storybook-root')
      const scope = root.locator('[data-theme]')
      await expect(scope).toHaveAttribute('data-theme', theme)
      await expect(scope).toHaveAttribute('data-density', density)
      await expect(root.locator('[lang]')).toHaveAttribute('lang', locale)
      await pinFonts(page)
      await checkFonts(root, scope)
      await prepareDependencies(page, state, locale, reach)
      const file = name + '.png'
      const comparison = { maxDiffPixels: 0, threshold: 0 }
      // The portaled detail card extends below the calendar.
      if (state === 'hover')
        await expect(page).toHaveScreenshot(file, comparison)
      else await expect(scope).toHaveScreenshot(file, comparison)
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
  for (const state of ['drag', 'review', 'changes', 'failed'] as const) {
    const name = ['timeline-reschedule', state, theme, density, locale].join(
      '-',
    )
    storyTest(name, async ({ page, browserName, storybook }, info) => {
      await scheduleStory(page, storybook, theme, density, locale)
      const root = page.locator('#storybook-root')
      const scope = root.locator('[data-theme]')
      await expect(scope).toHaveAttribute('data-theme', theme)
      await expect(scope).toHaveAttribute('data-density', density)
      await expect(root.locator('[lang]')).toHaveAttribute('lang', locale)
      await pinFonts(page)
      await checkFonts(root, scope)
      await prepareSchedule(page, state, locale)
      const file = name + '.png'
      await expect(scope).toHaveScreenshot(file, {
        maxDiffPixels: 0,
        threshold: 0,
      })
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
  for (const state of ['handle', 'drag', 'add', 'review'] as const) {
    const name = ['timeline-linking', state, theme, density, locale].join('-')
    storyTest(name, async ({ page, browserName, storybook }, info) => {
      await linkingStory(page, storybook, theme, density, locale)
      const root = page.locator('#storybook-root')
      const scope = root.locator('[data-theme]')
      await expect(scope).toHaveAttribute('data-theme', theme)
      await expect(scope).toHaveAttribute('data-density', density)
      await expect(root.locator('[lang]')).toHaveAttribute('lang', locale)
      await pinFonts(page)
      await checkFonts(root, scope)
      await prepareLinking(page, state, locale)
      const file = name + '.png'
      const comparison = { maxDiffPixels: 0, threshold: 0 }
      if (state === 'add') await expect(page).toHaveScreenshot(file, comparison)
      else await expect(scope).toHaveScreenshot(file, comparison)
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
  for (const state of ['range', 'open', 'preview', 'invalid'] as const) {
    const name = ['grid-dates', state, theme, density, locale].join('-')
    storyTest(name, async ({ page, browserName, storybook }, info) => {
      const args =
        'theme:' + theme + ';density:' + density + ';locale:' + locale
      const story =
        state === 'range' ? 'ui-grid--dates' : 'ui-daterangepicker--controlled'
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=' +
          story +
          '&args=' +
          args,
      )
      const scope = page.locator('#storybook-root [data-theme]')
      await expect(scope).toHaveAttribute('data-theme', theme)
      await expect(scope).toHaveAttribute('data-density', density)
      await expect(page.locator('#storybook-root [lang]')).toHaveAttribute(
        'lang',
        locale,
      )
      await pinFonts(page)
      const target = await prepareDateRange(page, state, locale, reach)
      const file = name + '.png'
      await expect(target).toHaveScreenshot(file, {
        maxDiffPixels: 0,
        threshold: 0,
      })
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
  for (const state of [
    'filter',
    'chips',
    'searching',
    'failed',
    'invalid',
  ] as const) {
    const name = ['grid-pickers', state, theme, density, locale].join('-')
    storyTest(name, async ({ page, browserName, storybook }, info) => {
      const args =
        'theme:' + theme + ';density:' + density + ';locale:' + locale
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-grid--pickers&args=' +
          args,
      )
      const scope = page.locator('#storybook-root [data-theme]')
      await expect(scope).toHaveAttribute('data-theme', theme)
      await expect(scope).toHaveAttribute('data-density', density)
      await expect(page.locator('#storybook-root [lang]')).toHaveAttribute(
        'lang',
        locale,
      )
      const grid = scope.getByRole('grid')
      await pinFonts(page)
      await preparePickerState(page, grid, locale, state)
      const file = name + '.png'
      await expect(grid).toHaveScreenshot(file, {
        maxDiffPixels: 0,
        threshold: 0,
      })
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
  for (const state of ['saves', 'invalid', 'conflict'] as const) {
    const name = ['grid-editable', state, theme, density, locale].join('-')
    storyTest(name, async ({ page, browserName, storybook }, info) => {
      const args =
        'theme:' + theme + ';density:' + density + ';locale:' + locale
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-grid--editable&args=' +
          args,
      )
      const scope = page.locator('#storybook-root [data-theme]')
      await expect(scope).toHaveAttribute('data-theme', theme)
      await expect(scope).toHaveAttribute('data-density', density)
      await expect(page.locator('#storybook-root [lang]')).toHaveAttribute(
        'lang',
        locale,
      )
      const grid = scope.getByRole('grid')
      await pinFonts(page)
      await prepareGridState(page, grid, locale, state)
      const file = name + '.png'
      await expect(grid).toHaveScreenshot(file, {
        maxDiffPixels: 0,
        threshold: 0,
      })
      info.annotations.push({
        type: 'comparison',
        description: browserName + '/' + file,
      })
    })
  }
}

for (const story of [
  'work-items',
  'grouped',
  'tree',
  'loading',
  'empty',
  'editable',
])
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
          await assertUnzoomedViewport(page)
          const root = page.locator('#storybook-root')
          const grid = root.getByRole(story === 'tree' ? 'treegrid' : 'grid')
          if (name === 'grid-editable-light-comfortable-en') {
            await checkEditing(page, grid, browserName)
            await page.reload()
          }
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
            await settleScroll(grid)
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
          await expect(grid).toBeFocused()
          await page.keyboard.press('Control+Home')
          await page.keyboard.press('F2')
          await expect(handle).toBeFocused()
          await page.keyboard.press('ArrowRight')
          await expect(handle).toHaveAttribute('aria-valuenow', '308')
          await page.keyboard.press('Escape')
          await expect(grid).toBeFocused()
          await performVerifiedDrag(page, handle, 20, '328', grid)
          await performVerifiedDrag(page, handle, 20, '348', grid)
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

const ZOOM_WHEEL_EVENTS = [
  { ctrlKey: true, deltaX: 80 },
  { ctrlKey: true, shiftKey: true, deltaY: 80 },
  { metaKey: true, deltaX: 80 },
  { metaKey: true, shiftKey: true, deltaY: 80 },
] as const

async function withOffBridgeVerticalProbe(
  page: Page,
  act: (probe: {
    readonly id: string
    readonly center: { readonly x: number; readonly y: number }
  }) => Promise<void>,
): Promise<number> {
  const id = '__native_vertical_wheel_probe'
  const center = await page.evaluate((probeId) => {
    const probe = document.createElement('div')
    probe.id = probeId
    probe.style.cssText =
      'position:fixed;left:16px;top:16px;width:200px;height:200px;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;z-index:2147483647'
    probe.addEventListener(
      'wheel',
      () => {
        probe.dataset.wheeled = '1'
      },
      { once: true, passive: true },
    )
    const inner = document.createElement('div')
    inner.style.cssText = 'width:1200px;height:2000px'
    probe.append(inner)
    document.body.append(probe)
    const rect = probe.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }, id)
  await act({ id, center })
  await expect
    .poll(() =>
      page.evaluate(
        (probeId) => document.getElementById(probeId)?.dataset.wheeled ?? '',
        id,
      ),
    )
    .toBe('1')
  return page.evaluate(
    (probeId) =>
      new Promise<number>((resolve) => {
        const waitFrames = (remaining: number, previous: number) => {
          requestAnimationFrame(() => {
            const probe = document.getElementById(probeId)
            const current = probe?.scrollTop ?? 0
            if (remaining <= 0 && Math.abs(current - previous) <= 0.5) {
              probe?.remove()
              resolve(Math.round(current))
              return
            }
            waitFrames(remaining - 1, current)
          })
        }
        requestAnimationFrame(() => {
          const probe = document.getElementById(probeId)
          waitFrames(2, probe?.scrollTop ?? 0)
        })
      }),
    id,
  )
}

async function measureNativeShiftWheelY(
  page: Page,
  deltaY: number,
): Promise<number> {
  return withOffBridgeVerticalProbe(page, async ({ center }) => {
    await page.mouse.move(center.x, center.y)
    await page.keyboard.down('Shift')
    await page.mouse.wheel(0, deltaY)
    await page.keyboard.up('Shift')
  })
}

async function assertZoomWheelIgnored(page: Page, surface: Locator) {
  const probeDeltaY = await withOffBridgeVerticalProbe(page, async ({ id }) => {
    await page.evaluate(
      ([probeId, events]) => {
        const probe = document.getElementById(probeId)
        const target = probe?.firstElementChild ?? probe
        if (!target) throw Error('Missing vertical wheel probe')
        for (const init of events)
          target.dispatchEvent(
            new WheelEvent('wheel', { bubbles: true, ...init }),
          )
      },
      [id, ZOOM_WHEEL_EVENTS] as const,
    )
  })
  const readOffsets = () =>
    page.evaluate(() => {
      const scroll = document.querySelector('[data-testid="timeline-scroll"]')
      const gStrip = document.querySelector(
        '[data-testid="grid-horizontal-strip"]',
      )
      const tStrip = document.querySelector(
        '[data-testid="timeline-horizontal-strip"]',
      )
      const top = scroll?.scrollTop ?? 0
      const maxTop = scroll
        ? Math.max(0, scroll.scrollHeight - scroll.clientHeight)
        : 0
      return {
        scrollTop: Math.round(top),
        remainingTop: Math.round(Math.max(0, maxTop - top)),
        gStripLeft: gStrip ? Math.round(gStrip.scrollLeft) : 0,
        tStripLeft: tStrip ? Math.round(tStrip.scrollLeft) : 0,
      }
    })
  const before = await readOffsets()
  const expectedScrollTop =
    before.scrollTop + Math.min(probeDeltaY, before.remainingTop)
  await surface.evaluate((el, events) => {
    for (const init of events)
      el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, ...init }))
  }, ZOOM_WHEEL_EVENTS)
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
  await expect
    .poll(async () => {
      const after = await readOffsets()
      return {
        gStripLeft: after.gStripLeft,
        tStripLeft: after.tStripLeft,
        scrollTop: after.scrollTop,
      }
    })
    .toEqual({
      gStripLeft: before.gStripLeft,
      tStripLeft: before.tStripLeft,
      scrollTop: expectedScrollTop,
    })
}

// A hand reaches a target over several moves. One jump would enter it before the page sees any movement.
async function reach(page: Page, target: Locator) {
  const box = await target.boundingBox()
  if (!box) throw Error('Missing pointer target')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
    steps: 5,
  })
}
async function settleScroll(scroller: Locator) {
  // WebKit can need more than the time limit below for the first frame of a page.
  await scroller.evaluate(
    () =>
      new Promise<number>((resolve) => {
        requestAnimationFrame(resolve)
      }),
  )
  await expect
    .poll(() =>
      scroller.evaluate(async (element) => {
        const top = element.scrollTop
        const left = element.scrollLeft
        await new Promise<number>((resolve) => {
          requestAnimationFrame(resolve)
        })
        return element.scrollTop === top && element.scrollLeft === left
      }),
    )
    .toBe(true)
}

async function checkTimeline(
  page: Page,
  root: Locator,
  name: string,
  storybook: string,
) {
  await assertUnzoomedViewport(page)
  const scroller = root.getByTestId('timeline-scroll')
  if (name === 'timeline-plan-gantt-light-comfortable-en') {
    const grid = root.getByRole('grid', { name: 'Work items' })
    const timeline = root.getByRole('grid', { name: 'Plan Gantt' })
    await settleScroll(scroller)

    // 1. Synchronous single-evaluation native vertical scroll proof on the exact same connected nodes,
    // verifying zero body/ancestor Y rewrites before and after event delivery.
    const nativeSync = await page.evaluate(() => {
      const scroll = document.querySelector('[data-testid="timeline-scroll"]')
      const gHead = document.querySelector(
        'table[aria-label="Work items"] thead',
      )
      const tHead = document.querySelector(
        '[data-timeline-viewport] [data-timeline-header]',
      )
      const gRow0 = document.querySelector(
        'table[aria-label="Work items"] tbody tr[data-index="0"]',
      )
      const tRow0 = document.querySelector(
        'table[aria-label="Plan Gantt"] tbody tr[data-index="0"]',
      )
      if (!scroll || !gHead || !tHead || !gRow0 || !tRow0) return null
      const ancestors: Element[] = []
      for (
        let el = gRow0.parentElement;
        el && el !== scroll;
        el = el.parentElement
      )
        ancestors.push(el)
      for (
        let el = tRow0.parentElement;
        el && el !== scroll;
        el = el.parentElement
      )
        if (!ancestors.includes(el)) ancestors.push(el)

      const snapshotStyles = () => ({
        gRowStyle: gRow0.getAttribute('style') ?? '',
        tRowStyle: tRow0.getAttribute('style') ?? '',
        ancestorStyles: ancestors.map((el) => el.getAttribute('style') ?? ''),
        ancestorTransforms: ancestors.map(
          (el) => getComputedStyle(el).transform,
        ),
      })
      const before = {
        gRowTop: gRow0.getBoundingClientRect().top,
        tRowTop: tRow0.getBoundingClientRect().top,
        styles: snapshotStyles(),
        hasScrollY: ancestors.some((el) =>
          (el.getAttribute('style') ?? '').includes('--scroll-y'),
        ),
      }
      // Synchronous native scrollTop mutation BEFORE any event listener or rAF can execute.
      scroll.scrollTop = 80
      const immediate = {
        gConnected: gRow0.isConnected,
        tConnected: tRow0.isConnected,
        gRowTop: gRow0.getBoundingClientRect().top,
        tRowTop: tRow0.getBoundingClientRect().top,
        gHeadTop: gHead.getBoundingClientRect().top,
        tHeadTop: tHead.getBoundingClientRect().top,
        scrollTop: scroll.getBoundingClientRect().top,
        styles: snapshotStyles(),
      }
      return { before, immediate }
    })
    if (!nativeSync) throw Error('Missing native scroll probe elements')
    expect(nativeSync.before.hasScrollY).toBe(false)
    expect(nativeSync.immediate.gConnected).toBe(true)
    expect(nativeSync.immediate.tConnected).toBe(true)
    expect(
      Math.abs(nativeSync.immediate.gRowTop - nativeSync.before.gRowTop + 80),
    ).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(nativeSync.immediate.tRowTop - nativeSync.before.tRowTop + 80),
    ).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(nativeSync.immediate.gHeadTop - nativeSync.immediate.scrollTop),
    ).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(nativeSync.immediate.tHeadTop - nativeSync.immediate.scrollTop),
    ).toBeLessThanOrEqual(0.5)
    expect(nativeSync.immediate.styles).toEqual(nativeSync.before.styles)

    // Let scroll events settle and confirm sticky heads & row Y styles stayed untouched.
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => {
            resolve(true)
          })
        }),
    )
    const settled = await page.evaluate(() => {
      const scroll = document.querySelector('[data-testid="timeline-scroll"]')
      const gHead = document.querySelector(
        'table[aria-label="Work items"] thead',
      )
      const tHead = document.querySelector(
        '[data-timeline-viewport] [data-timeline-header]',
      )
      const gRow0 = document.querySelector(
        'table[aria-label="Work items"] tbody tr[data-index="0"]',
      )
      const tRow0 = document.querySelector(
        'table[aria-label="Plan Gantt"] tbody tr[data-index="0"]',
      )
      if (!scroll || !gHead || !tHead || !gRow0 || !tRow0) return null
      return {
        gHeadDelta: Math.abs(
          gHead.getBoundingClientRect().top -
            scroll.getBoundingClientRect().top,
        ),
        tHeadDelta: Math.abs(
          tHead.getBoundingClientRect().top -
            scroll.getBoundingClientRect().top,
        ),
        gRowStyle: gRow0.getAttribute('style') ?? '',
        tRowStyle: tRow0.getAttribute('style') ?? '',
      }
    })
    expect(settled).not.toBeNull()
    expect(settled?.gHeadDelta ?? 99).toBeLessThanOrEqual(0.5)
    expect(settled?.tHeadDelta ?? 99).toBeLessThanOrEqual(0.5)
    expect(settled?.gRowStyle).toBe(nativeSync.before.styles.gRowStyle)
    expect(settled?.tRowStyle).toBe(nativeSync.before.styles.tRowStyle)

    await scroller.evaluate((el) => {
      el.scrollTop = 0
    })

    // 2. Focus retention, identical mounted index sets, exact row 500 position, and live density change at depth.
    await grid.focus()
    await expect(grid).toBeFocused()
    const measureAlignment = async () =>
      page.evaluate(() => {
        const gRows = Array.from(
          document.querySelectorAll('table[aria-label="Work items"] tbody tr'),
        )
        const tRows = Array.from(
          document.querySelectorAll('table[aria-label="Plan Gantt"] tbody tr'),
        )
        const gIds = gRows
          .map((row) => Number(row.getAttribute('data-index')))
          .sort((a, b) => a - b)
        const tIds = tRows
          .map((row) => Number(row.getAttribute('data-index')))
          .sort((a, b) => a - b)
        const sameIds =
          gIds.length === tIds.length &&
          gIds.every((id, idx) => id === tIds[idx])
        const tMap = new Map(
          tRows.map((row) => [
            row.getAttribute('data-index'),
            row.getBoundingClientRect(),
          ]),
        )
        let compared = 0
        for (const row of gRows) {
          const idx = row.getAttribute('data-index')
          const tRect = tMap.get(idx)
          if (!tRect) continue
          const gRect = row.getBoundingClientRect()
          if (
            Math.abs(gRect.top - tRect.top) > 0.5 ||
            Math.abs(gRect.height - tRect.height) > 0.5
          )
            return {
              ok: false,
              sameIds,
              compared,
              idx,
              gTop: gRect.top,
              tTop: tRect.top,
            }
          compared += 1
        }
        return { ok: sameIds && compared >= 8, sameIds, compared }
      })
    await expect
      .poll(measureAlignment)
      .toMatchObject({ ok: true, sameIds: true })

    await scroller.evaluate((el) => {
      el.scrollTop = 20000
    })
    await expect(timeline.locator('[data-index="500"]').first()).toBeAttached()
    await expect
      .poll(measureAlignment)
      .toMatchObject({ ok: true, sameIds: true })
    await expect(grid).toBeFocused()
    const row500Check = await page.evaluate(() => {
      const scroll = document.querySelector('[data-testid="timeline-scroll"]')
      const head = document.querySelector(
        '[data-timeline-viewport] [data-timeline-header]',
      )
      const row500 = document.querySelector(
        'table[aria-label="Plan Gantt"] tbody tr[data-index="500"]',
      )
      if (!scroll || !head || !row500) return null
      const headRect = head.getBoundingClientRect()
      const rowRect = row500.getBoundingClientRect()
      return {
        deltaFromHeader: rowRect.top - headRect.bottom,
        bodyViewportHeight: scroll.clientHeight - headRect.height,
      }
    })
    if (!row500Check) throw Error('Missing row 500 check')
    expect(Math.abs(row500Check.deltaFromHeader)).toBeLessThanOrEqual(1)
    expect(row500Check.bodyViewportHeight).toBe(480 - 56)

    // Live density switch at depth keeps both panes aligned and switches actual mounted row height 40 -> 32.
    await root.getByRole('button', { name: 'Compact' }).click()
    await expect
      .poll(() =>
        page.evaluate(() => {
          const gRow = document.querySelector(
            'table[aria-label="Work items"] tbody tr',
          )
          const tFace = document.querySelector(
            '[data-timeline-row] [data-timeline-bar-face]',
          )
          return {
            rowH: gRow ? Math.round(gRow.getBoundingClientRect().height) : 0,
            faceH: tFace ? Math.round(tFace.getBoundingClientRect().height) : 0,
          }
        }),
      )
      .toEqual({ rowH: 32, faceH: 24 })
    await expect
      .poll(measureAlignment)
      .toMatchObject({ ok: true, sameIds: true })
    await root.getByRole('button', { name: 'Comfortable' }).click()
    await expect
      .poll(() =>
        page.evaluate(() => {
          const scroll = document.querySelector(
            '[data-testid="timeline-scroll"]',
          )
          const gRow = document.querySelector(
            'table[aria-label="Work items"] tbody tr',
          )
          return {
            rowH: gRow ? Math.round(gRow.getBoundingClientRect().height) : 0,
            settled: (scroll?.scrollHeight ?? 0) >= 400000,
          }
        }),
      )
      .toEqual({ rowH: 40, settled: true })

    // 3. Last row (9999) fully visible at maximum scroll.
    await scroller.evaluate(
      (el) =>
        new Promise<void>((resolve) => {
          const maxTop = Math.max(0, el.scrollHeight - el.clientHeight)
          if (Math.abs(el.scrollTop - maxTop) <= 1) {
            resolve()
            return
          }
          el.addEventListener(
            'scroll',
            () => {
              resolve()
            },
            { once: true },
          )
          el.scrollTop = el.scrollHeight
        }),
    )
    await expect(timeline.locator('[data-index="9999"]').first()).toBeAttached()
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const scroll = document.querySelector(
            '[data-testid="timeline-scroll"]',
          )
          const head = document.querySelector(
            '[data-timeline-viewport] [data-timeline-header]',
          )
          const last = document.querySelector(
            'table[aria-label="Plan Gantt"] tbody tr[data-index="9999"]',
          )
          if (!scroll || !head || !last) return false
          const sRect = scroll.getBoundingClientRect()
          const hRect = head.getBoundingClientRect()
          const lRect = last.getBoundingClientRect()
          return (
            lRect.top >= hRect.bottom - 0.5 &&
            lRect.bottom <= sRect.bottom + 0.5
          )
        }),
      )
      .toBe(true)

    await scroller.evaluate((el) => {
      el.scrollTop = 0
    })
    await expect(grid.locator('[data-index="0"]').first()).toBeAttached()

    // 4. Real pinned row-header <th> and selection <td> positions, opaque fills, center cell motion,
    // trusted individual wheel gestures on Grid, and F2 ALONE after resetting X to 0.
    const gridStrip = root.getByTestId('grid-horizontal-strip')
    await expect(gridStrip).toBeVisible()
    const readGridCells = () =>
      page.evaluate(() => {
        const row = document.querySelector(
          'table[aria-label="Work items"] tbody tr[data-index]',
        )
        const sel = row?.querySelector('td:first-child')
        const title = row?.querySelector('th')
        const center = row?.querySelector('[aria-colindex="3"]')
        if (!sel || !title || !center) return null
        return {
          selLeft: sel.getBoundingClientRect().left,
          titleLeft: title.getBoundingClientRect().left,
          centerLeft: center.getBoundingClientRect().left,
          selBg: getComputedStyle(sel).backgroundColor,
          titleBg: getComputedStyle(title).backgroundColor,
        }
      })
    await settleScroll(scroller)
    await settleScroll(gridStrip)
    const cellsBefore = await readGridCells()
    if (!cellsBefore) throw Error('Missing real Grid selection/th/center cells')
    expect(cellsBefore.selBg).not.toBe('rgba(0, 0, 0, 0)')
    expect(cellsBefore.titleBg).not.toBe('rgba(0, 0, 0, 0)')

    const expectedGridShiftY = await measureNativeShiftWheelY(page, 40)
    const gridBox = await grid.boundingBox()
    if (!gridBox) throw Error('Missing Grid bounding box')
    await page.mouse.move(gridBox.x + 120, gridBox.y + 120)
    // Trusted preconverted horizontal wheel on Grid.
    await page.mouse.wheel(80, 0)
    await expect
      .poll(() => gridStrip.evaluate((el) => Math.round(el.scrollLeft)))
      .toBe(80)
    // Trusted Shift+wheel on Grid.
    const yBeforeGridShift = await scroller.evaluate((el) =>
      Math.round(el.scrollTop),
    )
    await page.keyboard.down('Shift')
    await page.mouse.wheel(0, 40)
    await page.keyboard.up('Shift')
    await expect
      .poll(() => gridStrip.evaluate((el) => Math.round(el.scrollLeft)))
      .toBe(120)
    await expect
      .poll(() => scroller.evaluate((el) => Math.round(el.scrollTop)))
      .toBe(yBeforeGridShift + expectedGridShiftY)
    // Dispatched Ctrl/Meta+wheel zoom gestures on Grid surface leave both strips unchanged and scrollTop matching native probe.
    await assertZoomWheelIgnored(page, grid)

    await expect
      .poll(async () => {
        const cellsAfter = await readGridCells()
        if (!cellsAfter) return null
        return {
          selStay: Math.abs(cellsAfter.selLeft - cellsBefore.selLeft) <= 0.5,
          titleStay:
            Math.abs(cellsAfter.titleLeft - cellsBefore.titleLeft) <= 0.5,
          centerMoved:
            Math.round(cellsBefore.centerLeft - cellsAfter.centerLeft) === 120,
        }
      })
      .toEqual({ selStay: true, titleStay: true, centerMoved: true })

    // Move to last column with End, reset X back to 0, then press F2 ALONE and assert X pans & handle is visible.
    await grid.focus()
    await page.keyboard.press('Control+Home')
    await page.keyboard.press('End')
    await gridStrip.evaluate(
      (el) =>
        new Promise<void>((resolve) => {
          if (el.scrollLeft === 0) {
            resolve()
            return
          }
          el.addEventListener(
            'scroll',
            () => {
              resolve()
            },
            { once: true },
          )
          el.scrollLeft = 0
        }),
    )
    await expect.poll(() => gridStrip.evaluate((el) => el.scrollLeft)).toBe(0)
    await page.keyboard.press('F2')
    await expect
      .poll(() => gridStrip.evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(0)
    await expect
      .poll(() =>
        page.evaluate(() => {
          const table = document.querySelector('table[aria-label="Work items"]')
          const active = document.activeElement
          if (!table || !active || !table.contains(active)) return false
          const tRect = table.getBoundingClientRect()
          const aRect = active.getBoundingClientRect()
          return (
            aRect.width > 0 &&
            aRect.right <= tRect.right + 2 &&
            aRect.left >= tRect.left - 2
          )
        }),
      )
      .toBe(true)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Home')
    await gridStrip.evaluate((el) => {
      el.scrollLeft = 0
    })
    await scroller.evaluate((el) => {
      el.scrollTop = 0
    })

    // 5. APG SplitPane: aria-controls, Escape cancel, committed drag, mixed menu collapse + Enter restore.
    const split = root.getByRole('separator', {
      name: 'Resize Work items pane',
    })
    const controlsMatch = await page.evaluate(() => {
      const sep = document.querySelector('[data-split-separator]')
      const controlsId = sep?.getAttribute('aria-controls') ?? ''
      const pane =
        controlsId !== '' ? document.getElementById(controlsId) : null
      const table = document.querySelector('table[aria-label="Work items"]')
      return pane !== null && table !== null && pane.contains(table)
    })
    expect(controlsMatch).toBe(true)
    await expect(split).toHaveAttribute('aria-valuenow', '420')
    const box = await split.boundingBox()
    if (!box) throw Error('Missing split handle')
    await observeNextPointerId(split)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await expect(split).toBeFocused()
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2)
    await expect(split).toHaveAttribute('aria-valuenow', '460')
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await expect(split).toHaveAttribute('aria-valuenow', '420')
    expect(await readReleasedDragState(split)).toEqual({
      hasPid: true,
      hasCapture: false,
      selection: '',
    })

    // Two consecutive committed drags: no text selection, no retained pointer capture, focus preserved.
    await performVerifiedDrag(page, split, 16, '436', split)
    await performVerifiedDrag(page, split, 14, '450', split)

    // 6. Narrow-host proof: leading pane yields first so trailing keeps measured timeline-pane-min,
    // elementFromPoint at trailing centre hits the timeline surface, trusted deltaX moves only that pane's strip,
    // Shift+wheel matches the measured native Y probe, and widening restores the stored preference (450).
    const originalViewport = page.viewportSize()
    try {
      await page.setViewportSize({ width: 420, height: 720 })
      const readNarrowLayout = () =>
        page.evaluate(() => {
          const scroll = document.querySelector(
            '[data-testid="timeline-scroll"]',
          )
          const probe = document.querySelector(
            '[data-timeline-probe="pane-min"]',
          )
          const sep = document.querySelector('[data-split-separator]')
          const vp = document.querySelector('[data-testid="timeline-viewport"]')
          const tStrip = document.querySelector(
            '[data-testid="timeline-horizontal-strip"]',
          )
          const gStrip = document.querySelector(
            '[data-testid="grid-horizontal-strip"]',
          )
          if (!scroll || !probe || !sep || !vp || !tStrip || !gStrip)
            return null
          const paneMin = Math.round(probe.getBoundingClientRect().width)
          const divider = Math.round(sep.getBoundingClientRect().width)
          const usable = scroll.clientWidth
          const expectedLeading = Math.max(0, usable - divider - paneMin)
          const trailingWidth = Math.round(vp.getBoundingClientRect().width)
          let ancestorOverflow = false
          let node: HTMLElement | null = scroll.parentElement
          while (node) {
            if (
              node.scrollLeft !== 0 ||
              node.scrollWidth > node.clientWidth + 1
            )
              ancestorOverflow = true
            node = node.parentElement
          }
          return {
            settled:
              !ancestorOverflow &&
              paneMin > 0 &&
              trailingWidth === paneMin &&
              Number(sep.getAttribute('aria-valuenow')) === expectedLeading &&
              tStrip.clientWidth === paneMin &&
              tStrip.scrollWidth > tStrip.clientWidth &&
              gStrip.clientWidth > 0 &&
              gStrip.scrollWidth > gStrip.clientWidth,
            paneMin,
            trailingWidth,
          }
        })
      await expect.poll(readNarrowLayout).toMatchObject({ settled: true })
      const narrowLayout = await readNarrowLayout()
      expect(narrowLayout?.paneMin).toBeGreaterThan(0)
      expect(narrowLayout?.trailingWidth).toBe(narrowLayout?.paneMin)

      const expectedShift50 = await measureNativeShiftWheelY(page, 50)
      const expectedShift40 = await measureNativeShiftWheelY(page, 40)

      const scrollerBox = await scroller.boundingBox()
      const leadingBox = await root
        .locator('[data-split-leading]')
        .boundingBox()
      const vpNarrow = await root.getByTestId('timeline-viewport').boundingBox()
      if (!scrollerBox || !leadingBox || !vpNarrow)
        throw Error('Missing narrow pane bounding boxes')
      expect(Math.round(vpNarrow.width)).toBe(narrowLayout?.paneMin)

      const centerY = scrollerBox.y + scrollerBox.height / 2
      const leadingCenterX = leadingBox.x + leadingBox.width / 2
      const trailingCenterX = vpNarrow.x + vpNarrow.width / 2

      const hitsBeforeWheel = await page.evaluate(
        ([lx, tx, y]) => {
          const leadingEl = document.querySelector('[data-split-leading]')
          const vpEl = document.querySelector(
            '[data-testid="timeline-viewport"]',
          )
          const lHit = document.elementFromPoint(lx, y)
          const tHit = document.elementFromPoint(tx, y)
          return {
            leadingOk: Boolean(
              leadingEl &&
              lHit &&
              (lHit === leadingEl || leadingEl.contains(lHit)),
            ),
            timelineOk: Boolean(
              vpEl && tHit && (tHit === vpEl || vpEl.contains(tHit)),
            ),
          }
        },
        [leadingCenterX, trailingCenterX, centerY] as const,
      )
      expect(hitsBeforeWheel).toEqual({ leadingOk: true, timelineOk: true })

      await page.mouse.move(leadingCenterX, centerY)
      await page.mouse.wheel(70, 0)
      await expect
        .poll(() =>
          page.evaluate(() => {
            const scroll = document.querySelector(
              '[data-testid="timeline-scroll"]',
            )
            const gStrip = document.querySelector(
              '[data-testid="grid-horizontal-strip"]',
            )
            const tStrip = document.querySelector(
              '[data-testid="timeline-horizontal-strip"]',
            )
            let ancestorScroll = 0
            let node: HTMLElement | null = scroll?.parentElement ?? null
            while (node) {
              ancestorScroll += Math.abs(node.scrollLeft)
              node = node.parentElement
            }
            return {
              ancestorScroll: Math.round(ancestorScroll),
              gStripLeft: gStrip ? Math.round(gStrip.scrollLeft) : -1,
              tStripLeft: tStrip ? Math.round(tStrip.scrollLeft) : -1,
              scrollTop: scroll ? Math.round(scroll.scrollTop) : -1,
            }
          }),
        )
        .toEqual({
          ancestorScroll: 0,
          gStripLeft: 70,
          tStripLeft: 0,
          scrollTop: 0,
        })

      await page.keyboard.down('Shift')
      await page.mouse.wheel(0, 50)
      await page.keyboard.up('Shift')
      await expect
        .poll(() =>
          page.evaluate(() => {
            const scroll = document.querySelector(
              '[data-testid="timeline-scroll"]',
            )
            const gStrip = document.querySelector(
              '[data-testid="grid-horizontal-strip"]',
            )
            const tStrip = document.querySelector(
              '[data-testid="timeline-horizontal-strip"]',
            )
            let ancestorScroll = 0
            let node: HTMLElement | null = scroll?.parentElement ?? null
            while (node) {
              ancestorScroll += Math.abs(node.scrollLeft)
              node = node.parentElement
            }
            return {
              ancestorScroll: Math.round(ancestorScroll),
              gStripLeft: gStrip ? Math.round(gStrip.scrollLeft) : -1,
              tStripLeft: tStrip ? Math.round(tStrip.scrollLeft) : -1,
              scrollTop: scroll ? Math.round(scroll.scrollTop) : -1,
            }
          }),
        )
        .toEqual({
          ancestorScroll: 0,
          gStripLeft: 120,
          tStripLeft: 0,
          scrollTop: expectedShift50,
        })

      await page.mouse.move(trailingCenterX, centerY)
      await page.mouse.wheel(60, 0)
      await expect
        .poll(() =>
          page.evaluate(() => {
            const scroll = document.querySelector(
              '[data-testid="timeline-scroll"]',
            )
            const gStrip = document.querySelector(
              '[data-testid="grid-horizontal-strip"]',
            )
            const tStrip = document.querySelector(
              '[data-testid="timeline-horizontal-strip"]',
            )
            let ancestorScroll = 0
            let node: HTMLElement | null = scroll?.parentElement ?? null
            while (node) {
              ancestorScroll += Math.abs(node.scrollLeft)
              node = node.parentElement
            }
            return {
              ancestorScroll: Math.round(ancestorScroll),
              gStripLeft: gStrip ? Math.round(gStrip.scrollLeft) : -1,
              tStripLeft: tStrip ? Math.round(tStrip.scrollLeft) : -1,
              scrollTop: scroll ? Math.round(scroll.scrollTop) : -1,
            }
          }),
        )
        .toEqual({
          ancestorScroll: 0,
          gStripLeft: 120,
          tStripLeft: 60,
          scrollTop: expectedShift50,
        })

      await page.keyboard.down('Shift')
      await page.mouse.wheel(0, 40)
      await page.keyboard.up('Shift')
      await expect
        .poll(() =>
          page.evaluate(() => {
            const scroll = document.querySelector(
              '[data-testid="timeline-scroll"]',
            )
            const gStrip = document.querySelector(
              '[data-testid="grid-horizontal-strip"]',
            )
            const tStrip = document.querySelector(
              '[data-testid="timeline-horizontal-strip"]',
            )
            let ancestorScroll = 0
            let node: HTMLElement | null = scroll?.parentElement ?? null
            while (node) {
              ancestorScroll += Math.abs(node.scrollLeft)
              node = node.parentElement
            }
            return {
              ancestorScroll: Math.round(ancestorScroll),
              gStripLeft: gStrip ? Math.round(gStrip.scrollLeft) : -1,
              tStripLeft: tStrip ? Math.round(tStrip.scrollLeft) : -1,
              scrollTop: scroll ? Math.round(scroll.scrollTop) : -1,
            }
          }),
        )
        .toEqual({
          ancestorScroll: 0,
          gStripLeft: 120,
          tStripLeft: 100,
          scrollTop: expectedShift50 + expectedShift40,
        })
    } finally {
      if (originalViewport) await page.setViewportSize(originalViewport)
    }
    await expect(split).toHaveAttribute('aria-valuenow', '450')

    // 7. Embedded Grid group row height uses --timeline-group-h (44 px) matching Timeline group row.
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-timeline--plan-gantt&args=theme:light;density:comfortable;locale:en;grouped:true',
    )
    await expect
      .poll(() =>
        page.evaluate(() => {
          const gGroup = document.querySelector(
            'table[aria-label="Work items"] tbody tr[data-timeline-group]',
          )
          const tGroup = document.querySelector(
            'table[aria-label="Plan Gantt"] tbody tr[data-timeline-group]',
          )
          if (!gGroup || !tGroup) return null
          return {
            gH: Math.round(gGroup.getBoundingClientRect().height),
            tH: Math.round(tGroup.getBoundingClientRect().height),
          }
        }),
      )
      .toEqual({ gH: 44, tH: 44 })

    // 8. Mode remount from initialMode:table -> Timeline reveals offscreen bar (X=560) & works with focus entry + wheel.
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-timeline--plan-gantt&args=theme:light;density:comfortable;locale:en;initialMode:table',
    )
    await expect(root.getByRole('grid', { name: 'Work items' })).toBeVisible()
    await expect(root.getByRole('grid', { name: 'Plan Gantt' })).toHaveCount(0)
    const tableHeaderH = await page.evaluate(
      () =>
        document
          .querySelector('table[aria-label="Work items"] thead')
          ?.getBoundingClientRect().height ?? 0,
    )
    expect(tableHeaderH).toBe(36)

    // Select row 6 (bar starts at day 14 = X 560) while in table mode, then switch to narrow Timeline.
    const tableGrid = root.getByRole('grid', { name: 'Work items' })
    await tableGrid.focus()
    for (let step = 0; step < 6; step += 1)
      await page.keyboard.press('ArrowDown')
    await page.setViewportSize({ width: 420, height: 720 })
    try {
      await root.getByRole('tab', { name: 'Timeline', exact: true }).click()
      await expect(
        root.getByRole('tab', { name: 'Timeline', exact: true }),
      ).toHaveAttribute('aria-selected', 'true')
      await expect(root.getByRole('tabpanel')).toBeVisible()
      await expect(root.getByRole('grid', { name: 'Plan Gantt' })).toBeVisible()
      const remountStrip = root.getByTestId('timeline-horizontal-strip')
      // Active bar on row 6 (X=560) must be revealed inside the 420 px viewport automatically!
      await expect
        .poll(() =>
          page.evaluate(() => {
            const vp = document
              .querySelector('[data-testid="timeline-viewport"]')
              ?.getBoundingClientRect()
            const table = document.querySelector(
              'table[aria-label="Plan Gantt"]',
            )
            const activeId = table?.getAttribute('aria-activedescendant') ?? ''
            const cell = activeId ? document.getElementById(activeId) : null
            if (!vp || !cell) return false
            const cRect = cell.getBoundingClientRect()
            return cRect.left >= vp.left - 1 && cRect.left < vp.right - 20
          }),
        )
        .toBe(true)
      // Pan away manually, then Tab into Timeline -> onFocus reveals the active bar back into view.
      await remountStrip.evaluate(
        (el) =>
          new Promise<void>((resolve) => {
            if (el.scrollLeft === 0) {
              resolve()
              return
            }
            el.addEventListener(
              'scroll',
              () => {
                resolve()
              },
              { once: true },
            )
            el.scrollLeft = 0
          }),
      )
      await expect
        .poll(() => remountStrip.evaluate((el) => el.scrollLeft))
        .toBe(0)
      await root.getByRole('grid', { name: 'Plan Gantt' }).focus()
      await expect
        .poll(() => remountStrip.evaluate((el) => el.scrollLeft))
        .toBeGreaterThan(200)
      // Wheel bridge continues working after remount.
      await settleScroll(remountStrip)
      const beforeWheel = await remountStrip.evaluate((el) => el.scrollLeft)
      const vpBox = await root.getByTestId('timeline-viewport').boundingBox()
      if (!vpBox) throw Error('Missing remounted viewport box')
      await page.mouse.move(vpBox.x + 120, vpBox.y + 120)
      await page.mouse.wheel(60, 0)
      await expect
        .poll(() => remountStrip.evaluate((el) => Math.round(el.scrollLeft)))
        .toBe(Math.round(beforeWheel + 60))
    } finally {
      if (originalViewport) await page.setViewportSize(originalViewport)
    }

    await root.getByRole('tab', { name: 'Table + Timeline' }).click()
    await expect(
      root.getByRole('tab', { name: 'Table + Timeline' }),
    ).toHaveAttribute('aria-selected', 'true')
    await expect(root.getByText('18 F')).toBeVisible()
    const splitHeaderH = await page.evaluate(
      () =>
        document
          .querySelector('table[aria-label="Work items"] thead')
          ?.getBoundingClientRect().height ?? 0,
    )
    expect(splitHeaderH).toBe(56)
    const stripStyle = await page.evaluate(() => {
      const stripRow = document.querySelector('[data-timeline-strip-row]')
      const tStrip = document.querySelector(
        '[data-testid="timeline-horizontal-strip"]',
      )
      const gStrip = document.querySelector(
        '[data-testid="grid-horizontal-strip"]',
      )
      const scroll = document.querySelector('[data-testid="timeline-scroll"]')
      if (!stripRow || !tStrip || !gStrip || !scroll) return null
      const probe = document.createElement('div')
      probe.style.minHeight = 'var(--timeline-strip-min)'
      document.body.append(probe)
      const stripMin = parseFloat(getComputedStyle(probe).minHeight)
      probe.remove()
      const hasThinScrollbarRule = (rules: CSSRuleList): boolean => {
        for (const rule of Array.from(rules)) {
          if (
            rule instanceof CSSStyleRule &&
            rule.selectorText
              .split(',')
              .some((sel) => sel.trim() === '[data-aster-scroll]') &&
            rule.style.getPropertyValue('scrollbar-width').trim() === 'thin'
          ) {
            return true
          }
          if ('cssRules' in rule && rule.cssRules instanceof CSSRuleList) {
            if (hasThinScrollbarRule(rule.cssRules)) return true
          }
        }
        return false
      }
      let declaresThinScrollbar = false
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList | null = null
        try {
          rules = sheet.cssRules
        } catch {
          rules = null
        }
        if (rules && hasThinScrollbarRule(rules)) {
          declaresThinScrollbar = true
          break
        }
      }
      const rowStyle = getComputedStyle(stripRow)
      return {
        height: stripRow.getBoundingClientRect().height,
        stripMin,
        borderTop: rowStyle.borderTopWidth,
        borderBottom: rowStyle.borderBottomWidth,
        tMatches: tStrip.matches('[data-aster-scroll]'),
        gMatches: gStrip.matches('[data-aster-scroll]'),
        vMatches: scroll.matches('[data-aster-scroll]'),
        declaresThinScrollbar,
      }
    })
    expect(stripStyle).not.toBeNull()
    expect(stripStyle?.stripMin ?? 0).toBeGreaterThan(0)
    expect(stripStyle?.height ?? 0).toBeGreaterThanOrEqual(
      stripStyle?.stripMin ?? 1,
    )
    expect(stripStyle?.borderTop).toBe('1px')
    expect(stripStyle?.borderBottom).toBe('0px')
    expect(stripStyle?.tMatches).toBe(true)
    expect(stripStyle?.gMatches).toBe(true)
    expect(stripStyle?.vMatches).toBe(true)
    expect(stripStyle?.declaresThinScrollbar).toBe(true)
  }

  if (name === 'timeline-people-schedule-dark-compact-en') {
    // 1. Zero clipped lane statistics & narrow keyboard disclosure.
    const statsFit = await page.evaluate(() => {
      const headers = Array.from(
        document.querySelectorAll('[data-lane-header]'),
      )
      if (headers.length < 4) return false
      for (const header of headers) {
        const hRect = header.getBoundingClientRect()
        const spans = Array.from(header.querySelectorAll('span'))
        for (const span of spans) {
          const sRect = span.getBoundingClientRect()
          if (sRect.height === 0) continue
          if (sRect.bottom > hRect.bottom + 0.5) return false
        }
      }
      return true
    })
    expect(statsFit).toBe(true)

    // Narrow pane to 180 px and verify single keyboard-operable disclosure button opens full lane stats.
    const split = root.getByRole('separator', { name: 'Resize Assignee pane' })
    await split.focus()
    await page.keyboard.press('Home')
    await expect(split).toHaveAttribute('aria-valuenow', '180')
    const laneInfo = root.getByRole('button', {
      name: 'Active assignee details',
    })
    await laneInfo.focus()
    await page.keyboard.press('Enter')
    await expect(root.getByRole('dialog')).toBeVisible()
    await expect(
      root.getByRole('dialog').getByText(/4 scheduled.*unscheduled/),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(root.getByRole('dialog')).toHaveCount(0)

    // 2. 20 px root font scaling: measure ACTUAL mounted bar face (not hidden sr-only probe!),
    // verifying zero overlaps/overflows and aligned lanes.
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '20px'
    })
    await expect
      .poll(() =>
        page.evaluate(() => {
          const mountedFace = document.querySelector(
            '[data-timeline-row] [data-timeline-bar-face]',
          )
          const lane0 = document.querySelector(
            '[data-timeline-row][data-index="0"]',
          )
          const head0 = document.querySelector(
            '[data-lane-header][data-index="0"]',
          )
          if (!mountedFace || !lane0 || !head0) return { ok: false }
          const barH = Math.round(mountedFace.getBoundingClientRect().height)
          const lRect = lane0.getBoundingClientRect()
          const hRect = head0.getBoundingClientRect()
          const bars = Array.from(
            lane0.querySelectorAll('[data-timeline-bar]'),
          ).map((el) => el.getBoundingClientRect())
          let overlaps = 0
          let overflows = 0
          for (let i = 0; i < bars.length; i += 1) {
            const a = bars.at(i)
            if (!a) continue
            if (a.bottom > lRect.bottom + 0.5) overflows += 1
            for (let j = i + 1; j < bars.length; j += 1) {
              const b = bars.at(j)
              if (!b) continue
              if (
                a.left < b.right &&
                b.left < a.right &&
                a.top < b.bottom &&
                b.top < a.bottom
              )
                overlaps += 1
            }
          }
          return {
            ok:
              barH === 30 &&
              bars.length >= 3 &&
              overlaps === 0 &&
              overflows === 0 &&
              Math.abs(lRect.height - hRect.height) <= 0.5,
            barH,
            overlaps,
            overflows,
          }
        }),
      )
      .toMatchObject({ ok: true, barH: 30, overlaps: 0, overflows: 0 })
  }

  if (name === 'timeline-people-schedule-light-comfortable-zh-CN') {
    // 1. Pixel-exact lane alignment, zero bar overlap, and resolved aria-activedescendant + aria-describedby.
    const checkLanes = async () =>
      page.evaluate(() => {
        const headers = Array.from(
          document.querySelectorAll('[data-lane-header]'),
        )
        const rows = Array.from(
          document.querySelectorAll('[data-timeline-row]'),
        )
        const rowMap = new Map(
          rows.map((row) => [
            row.getAttribute('data-index'),
            row.getBoundingClientRect(),
          ]),
        )
        let compared = 0
        for (const header of headers) {
          const idx = header.getAttribute('data-index')
          const rRect = rowMap.get(idx)
          if (!rRect) continue
          const hRect = header.getBoundingClientRect()
          if (
            Math.abs(hRect.top - rRect.top) > 0.5 ||
            Math.abs(hRect.height - rRect.height) > 0.5
          )
            return { ok: false, compared }
          compared += 1
        }
        const lane0 = document.querySelector(
          '[data-timeline-row][data-index="0"]',
        )
        const bars = lane0
          ? Array.from(lane0.querySelectorAll('[data-timeline-bar]')).map((b) =>
              b.getBoundingClientRect(),
            )
          : []
        let overlaps = 0
        for (let i = 0; i < bars.length; i += 1)
          for (let j = i + 1; j < bars.length; j += 1) {
            const a = bars[i]
            const b = bars[j]
            if (!a || !b) continue
            const xOverlap = a.left < b.right && b.left < a.right
            const yOverlap = a.top < b.bottom && b.top < a.bottom
            if (xOverlap && yOverlap) overlaps += 1
          }
        const table = document.querySelector('table[role="grid"]')
        const activeId = table?.getAttribute('aria-activedescendant') ?? ''
        const activeEl = activeId ? document.getElementById(activeId) : null
        const descId = activeEl?.getAttribute('aria-describedby') ?? ''
        const descText = descId
          ? (document.getElementById(descId)?.textContent ?? '')
          : ''
        return {
          ok:
            compared >= 4 &&
            bars.length >= 3 &&
            overlaps === 0 &&
            activeEl !== null &&
            descText.length > 0,
        }
      })
    await expect.poll(checkLanes).toMatchObject({ ok: true })

    // 1b. Lane header stats separators (aria-hidden, tabular-nums) and instant bar hover elevation without layout shift.
    const lanePolish = await page.evaluate(() => {
      const head0 = document.querySelector('[data-lane-header][data-index="0"]')
      const statsEl = head0?.querySelector('[data-lane-stats]')
      const seps = head0
        ? Array.from(head0.querySelectorAll('[data-lane-stat-separator]'))
        : []
      if (!statsEl || seps.length !== 2) return null
      return {
        numeric: getComputedStyle(statsEl).fontVariantNumeric,
        sepTexts: seps.map((s) => s.textContent),
        sepHidden: seps.every((s) => s.getAttribute('aria-hidden') === 'true'),
        text: statsEl.textContent,
      }
    })
    expect(lanePolish).not.toBeNull()
    expect(lanePolish?.numeric).toContain('tabular-nums')
    expect(lanePolish?.sepTexts).toEqual(['·', '·'])
    expect(lanePolish?.sepHidden).toBe(true)
    expect(lanePolish?.text).toMatch(/^已排期 4·\d+h·未排期 \d+$/)

    const barFace = root
      .locator('[data-timeline-row][data-index="0"] [data-timeline-bar-face]')
      .first()
    await settleScroll(scroller)
    const barBeforeHover = await barFace.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return {
        shadow: s.boxShadow,
        duration: s.transitionDuration,
        rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      }
    })
    expect(barBeforeHover.shadow).toBe('none')
    expect(barBeforeHover.duration).toBe('0s')
    await barFace.hover()
    const barDuringHover = await barFace.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return {
        shadow: s.boxShadow,
        duration: s.transitionDuration,
        rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      }
    })
    expect(barDuringHover.shadow).not.toBe('none')
    expect(barDuringHover.duration).toBe('0s')
    expect(barDuringHover.rect).toEqual(barBeforeHover.rect)
    await page.mouse.move(0, 0)

    // 2. Real visual layering via document.elementsFromPoint at Today's X overlapping a bar.
    const layeringOk = await page.evaluate(() => {
      const today = document.querySelector('[data-timeline-today]')
      const bars = Array.from(
        document.querySelectorAll(
          '[data-timeline-row] [data-timeline-bar-face]',
        ),
      )
      if (!today) return false
      const tRect = today.getBoundingClientRect()
      const overlapping = bars.find((el) => {
        const r = el.getBoundingClientRect()
        return r.left < tRect.left && r.right > tRect.right && r.height > 0
      })
      if (!overlapping) return false
      const oRect = overlapping.getBoundingClientRect()
      const stack = document.elementsFromPoint(
        tRect.left + tRect.width / 2,
        oRect.top + oRect.height / 2,
      )
      const barIdx = stack.findIndex(
        (el) => el === overlapping || overlapping.contains(el),
      )
      const todayIdx = stack.indexOf(today)
      return barIdx >= 0 && (todayIdx === -1 || barIdx < todayIdx)
    })
    expect(layeringOk).toBe(true)

    // 3. Trusted individual wheel gestures: preconverted X, Shift+wheel, diagonal, vertical, zoom, and strip-origin.
    const expectedTimelineShiftY = await measureNativeShiftWheelY(page, 80)
    const viewport = root.getByTestId('timeline-viewport')
    const strip = root.getByTestId('timeline-horizontal-strip')
    const vpBox = await viewport.boundingBox()
    if (!vpBox) throw Error('Missing timeline viewport box')
    await page.mouse.move(vpBox.x + 120, vpBox.y + 120)
    // (a) Preconverted horizontal wheel.
    await page.mouse.wheel(120, 0)
    await expect
      .poll(() => strip.evaluate((el) => Math.round(el.scrollLeft)))
      .toBe(120)
    // (b) Shift+wheel advances X once without doubling, with vertical delta matching native probe.
    const yBeforeTimelineShift = await scroller.evaluate((el) =>
      Math.round(el.scrollTop),
    )
    await page.keyboard.down('Shift')
    await page.mouse.wheel(0, 80)
    await page.keyboard.up('Shift')
    await expect
      .poll(() => strip.evaluate((el) => Math.round(el.scrollLeft)))
      .toBe(200)
    await expect
      .poll(() => scroller.evaluate((el) => Math.round(el.scrollTop)))
      .toBe(yBeforeTimelineShift + expectedTimelineShiftY)
    // (c) Diagonal wheel forwards X to strip AND native Y to scroller.
    const yBeforeDiag = await scroller.evaluate((el) =>
      Math.round(el.scrollTop),
    )
    await page.mouse.wheel(50, 60)
    await expect
      .poll(() => strip.evaluate((el) => Math.round(el.scrollLeft)))
      .toBe(250)
    await expect
      .poll(() => scroller.evaluate((el) => Math.round(el.scrollTop)))
      .toBeGreaterThan(yBeforeDiag)
    // (d) Pure vertical wheel leaves strip X unchanged and advances scroller Y.
    const yBeforeVert = await scroller.evaluate((el) =>
      Math.round(el.scrollTop),
    )
    await page.mouse.wheel(0, 60)
    await expect
      .poll(() => scroller.evaluate((el) => Math.round(el.scrollTop)))
      .toBeGreaterThan(yBeforeVert)
    await expect
      .poll(() => strip.evaluate((el) => Math.round(el.scrollLeft)))
      .toBe(250)
    // (e) Dispatched Ctrl/Meta+wheel zoom gestures on timeline surface leave both strips unchanged and scrollTop matching native probe.
    await assertZoomWheelIgnored(page, viewport)
    // (f) Strip-origin wheel never reaches the pane bridge (sibling DOM isolation).
    await viewport.evaluate((el) => {
      ;(el as HTMLElement & { __wheelLeaks?: number }).__wheelLeaks = 0
      el.addEventListener(
        'wheel',
        () => {
          const host = el as HTMLElement & { __wheelLeaks?: number }
          host.__wheelLeaks = (host.__wheelLeaks ?? 0) + 1
        },
        { passive: true },
      )
    })
    const stripBox = await strip.boundingBox()
    if (!stripBox) throw Error('Missing timeline horizontal strip box')
    await page.mouse.move(stripBox.x + 100, stripBox.y + stripBox.height / 2)
    await page.mouse.wheel(60, 0)
    await expect
      .poll(() => strip.evaluate((el) => Math.round(el.scrollLeft)))
      .toBe(310)
    const leakedToViewport = await viewport.evaluate(
      (el) => (el as HTMLElement & { __wheelLeaks?: number }).__wheelLeaks ?? 0,
    )
    expect(leakedToViewport).toBe(0)

    // 4. Sticky upper-tier month label remains visible while scrolled inside December.
    const upperVisible = await page.evaluate(() => {
      const vp = document
        .querySelector('[data-testid="timeline-viewport"]')
        ?.getBoundingClientRect()
      const dec = Array.from(
        document.querySelectorAll('[data-timeline-tier-upper] span'),
      ).find((el) => el.textContent.includes('2026'))
      if (!vp || !dec) return false
      const rect = dec.getBoundingClientRect()
      return rect.left >= vp.left - 1 && rect.right > vp.left + 32
    })
    expect(upperVisible).toBe(true)

    // 5. Tall 15-sub-lane row vertical sub-lane reveal on End and Enter.
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-timeline--people-schedule&args=theme:light;density:comfortable;locale:zh-CN;tallLane:true',
    )
    const tallTable = root.getByRole('grid', { name: '人员排期' })
    const tallScroller = root.getByTestId('timeline-scroll')
    await expect(
      tallTable.locator('[data-timeline-bar]').nth(14),
    ).toBeAttached()
    await tallTable.focus()
    await page.keyboard.press('End')
    await expect
      .poll(() =>
        page.evaluate(() => {
          const scroll = document.querySelector(
            '[data-testid="timeline-scroll"]',
          )
          const head = document.querySelector(
            '[data-timeline-viewport] [data-timeline-header]',
          )
          const table = document.querySelector('table[role="grid"]')
          const activeId = table?.getAttribute('aria-activedescendant') ?? ''
          const cell = activeId ? document.getElementById(activeId) : null
          if (!scroll || !head || !cell) return false
          const sRect = scroll.getBoundingClientRect()
          const hRect = head.getBoundingClientRect()
          const cRect = cell.getBoundingClientRect()
          return (
            scroll.scrollTop > 0 &&
            cRect.top >= hRect.bottom - 1 &&
            cRect.bottom <= sRect.bottom + 1
          )
        }),
      )
      .toBe(true)
    // Scroll back to top manually, then press Enter -> sub-lane 14 reveals vertically before opening card!
    await tallScroller.evaluate(
      (el) =>
        new Promise<void>((resolve) => {
          if (el.scrollTop === 0) {
            resolve()
            return
          }
          el.addEventListener(
            'scroll',
            () => {
              resolve()
            },
            { once: true },
          )
          el.scrollTop = 0
        }),
    )
    await expect.poll(() => tallScroller.evaluate((el) => el.scrollTop)).toBe(0)
    await page.keyboard.press('Enter')
    await expect(root.getByRole('dialog')).toBeVisible()
    await expect
      .poll(() => tallScroller.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0)
    await page.keyboard.press('Escape')

    // 6. Middle Today centering (2027-01-15, x = 1820).
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-timeline--people-schedule&args=theme:light;density:comfortable;locale:zh-CN;todayPreset:middle',
    )
    const middleStrip = root.getByTestId('timeline-horizontal-strip')
    const middleViewport = root.getByTestId('timeline-viewport')
    await expect(middleStrip).toBeVisible()
    await root.getByRole('button', { name: '今天' }).click()
    await expect
      .poll(async () => {
        const vpWidth = await middleViewport.evaluate((el) => el.clientWidth)
        const scrollLeft = await middleStrip.evaluate((el) => el.scrollLeft)
        const expected = Math.round(45 * 40 + 20 - vpWidth / 2)
        return Math.abs(scrollLeft - expected) <= 2 && scrollLeft > 500
      })
      .toBe(true)

    // 7. Out-of-range Today disables Today button and omits Today line.
    for (const preset of ['before-range', 'after-range'] as const) {
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-timeline--people-schedule&args=theme:light;density:comfortable;locale:zh-CN;todayPreset:' +
          preset,
      )
      await expect(root.getByRole('button', { name: '今天' })).toBeDisabled()
      await expect(root.locator('[data-timeline-today]')).toHaveCount(0)
    }
  }

  if (name === 'timeline-scales-year-light-compact-en') {
    const timeline = root.getByRole('grid', { name: 'Project timeline' })

    // 1. Exact 1 px painted marks, fractional milestone centers, unclipped edge diamond,
    // usable >= 24x24 cluster targets, and exact holiday X = 22 px.
    const yearMetrics = await page.evaluate(() => {
      const track = document.querySelector('table[role="grid"] tbody')
      const trackLeft = track?.getBoundingClientRect().left ?? 0
      const marks = Array.from(
        document.querySelectorAll(
          '[data-timeline-row][data-index="0"] [data-timeline-mark]',
        ),
      ).map((el) => {
        const r = el.getBoundingClientRect()
        return { x: Math.round(r.left - trackLeft), w: Math.round(r.width) }
      })
      const cluster0 = document
        .querySelector(
          '[data-timeline-row][data-index="0"] [data-timeline-cluster]',
        )
        ?.getBoundingClientRect()
      const diamonds1 = Array.from(
        document.querySelectorAll(
          '[data-timeline-row][data-index="1"] [data-timeline-diamond]',
        ),
      ).map((el) => {
        const r = el.getBoundingClientRect()
        return r.left - trackLeft + r.width / 2
      })
      const cluster1 = document
        .querySelector(
          '[data-timeline-row][data-index="1"] [data-timeline-cluster]',
        )
        ?.getBoundingClientRect()
      const edgeDiamond = document
        .querySelector(
          '[data-timeline-row][data-index="2"] [data-timeline-diamond] > span',
        )
        ?.getBoundingClientRect()
      const cols = Array.from(
        document.querySelectorAll('[data-nonworking-column]'),
      )
      const dec23 = cols.find((el) => {
        const r = el.getBoundingClientRect()
        return Math.round(r.left - trackLeft) === 22
      })
      return {
        marks,
        cluster0W: cluster0?.width ?? 0,
        cluster0H: cluster0?.height ?? 0,
        diamonds1,
        cluster1W: cluster1?.width ?? 0,
        cluster1H: cluster1?.height ?? 0,
        edgeDiamondW: edgeDiamond?.width ?? 0,
        dec23W: dec23 ? Math.round(dec23.getBoundingClientRect().width) : 0,
        dec23Border: dec23 ? getComputedStyle(dec23).borderRightWidth : '',
      }
    })
    expect(yearMetrics.marks).toEqual([
      { x: 9, w: 1 },
      { x: 10, w: 1 },
    ])
    expect(yearMetrics.cluster0W).toBeGreaterThanOrEqual(24)
    expect(yearMetrics.cluster0H).toBeGreaterThanOrEqual(24)
    expect(yearMetrics.diamonds1).toHaveLength(2)
    expect(
      Math.abs((yearMetrics.diamonds1[0] ?? 0) - 20.5),
    ).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs((yearMetrics.diamonds1[1] ?? 0) - 21.5),
    ).toBeLessThanOrEqual(0.5)
    expect(yearMetrics.cluster1W).toBeGreaterThanOrEqual(24)
    expect(yearMetrics.cluster1H).toBeGreaterThanOrEqual(24)
    expect(yearMetrics.edgeDiamondW).toBeGreaterThanOrEqual(10)
    expect(yearMetrics.dec23W).toBe(1)
    expect(yearMetrics.dec23Border).toBe('0px')

    // 2. Real coordinate click on cluster -> select choice 1 -> close -> coordinate click ->
    // select choice 2 (Dec 11) -> Escape restores focus -> direct Enter opens Dec 11 detail (NOT chooser!).
    const cluster0Loc = root
      .locator('[data-timeline-row][data-index="0"] [data-timeline-cluster]')
      .first()
    const cBox = await cluster0Loc.boundingBox()
    if (!cBox) throw Error('Missing Year cluster 0 bounding box')
    await page.mouse.click(cBox.x + cBox.width / 2, cBox.y + cBox.height / 2)
    await expect(
      root.getByRole('dialog').getByText('3 overlapping items'),
    ).toBeVisible()
    await root
      .getByRole('dialog')
      .getByRole('button', { name: /Prepare the release plan/ })
      .click()
    await expect(
      root.getByRole('dialog').getByText('Prepare the release plan'),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(timeline).toBeFocused()

    await page.mouse.click(cBox.x + cBox.width / 2, cBox.y + cBox.height / 2)
    await root
      .getByRole('dialog')
      .getByRole('button', { name: /Refresh the project dashboard/ })
      .click()
    await expect(
      root.getByRole('dialog').getByText('Refresh the project dashboard'),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(timeline).toBeFocused()

    // Direct Enter on clustered item s0-d11 MUST open its detail card, not the chooser.
    await page.keyboard.press('Enter')
    const directDialog = root.getByRole('dialog')
    await expect(directDialog).toBeVisible()
    await expect(
      directDialog.getByText('Refresh the project dashboard'),
    ).toBeVisible()
    await expect(directDialog.getByText('3 overlapping items')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(timeline).toBeFocused()

    // 3. Partial 1 px final ticks (end on Jan 1): BOTH upper tick (2027) and lower tick (H1) stay strictly 1 px wide.
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-timeline--scales-year&args=theme:light;density:compact;locale:en;endOnJan1:true',
    )
    await expect
      .poll(() =>
        page.evaluate(() => {
          const upper = Array.from(
            document.querySelectorAll('[data-timeline-tier-upper] > div > div'),
          )
          const lower = Array.from(
            document.querySelectorAll('[data-timeline-tier-lower] > div > div'),
          )
          const lastUpper = upper.at(-1)
          const lastLower = lower.at(-1)
          if (!lastUpper || !lastLower) return null
          return {
            upperW: Math.round(lastUpper.getBoundingClientRect().width),
            lowerW: Math.round(lastLower.getBoundingClientRect().width),
            upperBorder: getComputedStyle(lastUpper).borderRightWidth,
            lowerBorder: getComputedStyle(lastLower).borderRightWidth,
          }
        }),
      )
      .toEqual({
        upperW: 1,
        lowerW: 1,
        upperBorder: '0px',
        lowerBorder: '0px',
      })
  }
  await assertUnzoomedViewport(page)
}

for (const story of [
  'plan-gantt',
  'people-schedule',
  'scales',
  'scales-year',
  'loading',
  'empty',
])
  for (const theme of ['light', 'dark'])
    for (const density of ['compact', 'comfortable'])
      for (const locale of ['en', 'zh-CN']) {
        const name = ['timeline', story, theme, density, locale].join('-')
        storyTest(name, async ({ page, browserName, storybook }, info) => {
          const args =
            'theme:' + theme + ';density:' + density + ';locale:' + locale
          await page.goto(
            storybook +
              '/iframe.html?viewMode=story&embed=true&id=ui-timeline--' +
              story +
              '&args=' +
              args,
          )
          await assertUnzoomedViewport(page)
          const root = page.locator('#storybook-root')
          const frame = root
            .locator('[data-theme] > :not([data-overlay-host])')
            .first()
          await expect(root.locator('[data-theme]')).toHaveAttribute(
            'data-theme',
            theme,
          )
          await expect(root.locator('[data-density]')).toHaveAttribute(
            'data-density',
            density,
          )
          await expect(root.locator('[lang]')).toHaveAttribute('lang', locale)
          const scroller = root.getByTestId('timeline-scroll')
          await expect(scroller).toBeVisible()
          await expect(
            root.locator('[data-timeline-tier-lower] span').first(),
          ).toBeVisible()
          if (story !== 'empty') {
            await expect(
              root.locator('[data-timeline-row]').first(),
            ).toBeVisible()
            if (story !== 'loading') {
              await expect(
                root.locator('[data-timeline-bar]').first(),
              ).toBeVisible()
            }
          }
          if (story === 'loading') {
            await scroller.evaluate((element) => {
              element.scrollTop = 2600
            })
            await expect(
              root.locator('[data-timeline-row][aria-busy="true"]').first(),
            ).toBeVisible()
          }
          await pinFonts(page)
          await checkFonts(root, frame)
          await page.mouse.move(0, 0)
          const file = name + '.png'
          await expect(frame).toHaveScreenshot(file, {
            maxDiffPixels: 0,
            threshold: 0,
          })
          info.annotations.push({
            type: 'comparison',
            description: browserName + '/' + file,
          })
          await checkTimeline(page, root, name, storybook)
        })
      }

function everyTimeToken(raw: string, expected: string): boolean {
  const parts = raw.split(/,(?![^(]*\))/).map((item) => item.trim())
  return parts.length > 0 && parts.every((item) => item === expected)
}

function splitProperties(raw: string): readonly string[] {
  return raw.split(',').map((item) => item.trim())
}

type ResolvedMotionTokens = {
  readonly durationFast: string
  readonly durationFastMs: number
  readonly durationBase: string
  readonly durationBaseMs: number
  readonly delayIntent: string
  readonly delayIntentMs: number
  readonly easeEnter: string
  readonly easeExit: string
  readonly pulseName: string
  readonly pulseDuration: string
}

async function readMotionTokens(page: Page): Promise<ResolvedMotionTokens> {
  const tokens = await page.evaluate(() => {
    const rootStyle = getComputedStyle(document.documentElement)
    for (const key of [
      '--aster-transition-duration-fast',
      '--aster-transition-duration-base',
      '--aster-transition-delay-intent',
      '--aster-ease-enter',
      '--aster-ease-exit',
      '--aster-animate-pulse',
    ]) {
      if (!rootStyle.getPropertyValue(key).trim())
        throw Error('Missing motion token ' + key)
    }
    const probe = document.createElement('div')
    document.body.append(probe)
    try {
      const read = (
        cssText: string,
        pick: (s: CSSStyleDeclaration) => string,
      ) => {
        probe.style.cssText = cssText
        return pick(getComputedStyle(probe))
      }
      const toMs = (value: string) =>
        value.endsWith('ms')
          ? Math.round(parseFloat(value))
          : Math.round(parseFloat(value) * 1000)
      const durationFast = read(
        'transition-duration:var(--aster-transition-duration-fast)',
        (s) => s.transitionDuration,
      )
      const durationBase = read(
        'transition-duration:var(--aster-transition-duration-base)',
        (s) => s.transitionDuration,
      )
      const delayIntent = read(
        'transition-delay:var(--aster-transition-delay-intent)',
        (s) => s.transitionDelay,
      )
      const easeEnter = read(
        'transition-timing-function:var(--aster-ease-enter)',
        (s) => s.transitionTimingFunction,
      )
      const easeExit = read(
        'transition-timing-function:var(--aster-ease-exit)',
        (s) => s.transitionTimingFunction,
      )
      probe.style.cssText = 'animation:var(--aster-animate-pulse)'
      const animStyle = getComputedStyle(probe)
      const pulseName = animStyle.animationName
      const pulseDuration = animStyle.animationDuration
      return {
        durationFast,
        durationFastMs: toMs(durationFast),
        durationBase,
        durationBaseMs: toMs(durationBase),
        delayIntent,
        delayIntentMs: toMs(delayIntent),
        easeEnter,
        easeExit,
        pulseName,
        pulseDuration,
      }
    } finally {
      probe.remove()
    }
  })
  expect(tokens.durationFastMs).toBeGreaterThan(0)
  expect(tokens.durationBaseMs).toBeGreaterThan(tokens.durationFastMs)
  expect(tokens.delayIntentMs).toBeGreaterThan(0)
  expect(tokens.pulseName).toBe('aster-pulse')
  expect(parseFloat(tokens.pulseDuration)).toBeGreaterThan(0)
  expect(tokens.easeEnter).not.toBe(tokens.easeExit)
  return tokens
}

type RecordedScrollOptions = {
  readonly left?: number
  readonly top?: number
  readonly behavior?: ScrollBehavior
}

type RecordedScrollCall = {
  readonly target: string
  readonly options: RecordedScrollOptions
}

type ScrollRecorderWindow = Window & {
  __asterScrollCalls?: RecordedScrollCall[]
}

async function installScrollRecorder(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const win = window as ScrollRecorderWindow
    win.__asterScrollCalls = []

    const describeTarget = (el: Element): string =>
      el.getAttribute('data-testid') ?? el.getAttribute('role') ?? el.localName

    const normalizeOptions = (
      first?: ScrollToOptions | number,
      second?: number,
    ): RecordedScrollOptions => {
      if (typeof first === 'number') {
        return {
          left: first,
          ...(typeof second === 'number' ? { top: second } : {}),
        }
      }
      if (first !== undefined) {
        return {
          ...(typeof first.left === 'number' ? { left: first.left } : {}),
          ...(typeof first.top === 'number' ? { top: first.top } : {}),
          ...(typeof first.behavior === 'string'
            ? { behavior: first.behavior }
            : {}),
        }
      }
      return {}
    }

    const pushCall = (
      el: Element,
      first?: ScrollToOptions | number,
      second?: number,
    ) => {
      const list = win.__asterScrollCalls ?? []
      win.__asterScrollCalls = list
      list.push({
        target: describeTarget(el),
        options: normalizeOptions(first, second),
      })
    }

    const scrollToFn: unknown = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'scrollTo',
    )?.value
    const scrollByFn: unknown = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'scrollBy',
    )?.value
    if (typeof scrollToFn !== 'function' || typeof scrollByFn !== 'function')
      throw Error('Missing Element.prototype scroll methods')

    Element.prototype.scrollTo = function (
      this: Element,
      first?: ScrollToOptions | number,
      second?: number,
    ) {
      pushCall(this, first, second)
      const args =
        typeof first === 'number'
          ? [first, second ?? 0]
          : first !== undefined
            ? [first]
            : []
      Reflect.apply(scrollToFn, this, args)
    }

    Element.prototype.scrollBy = function (
      this: Element,
      first?: ScrollToOptions | number,
      second?: number,
    ) {
      pushCall(this, first, second)
      const args =
        typeof first === 'number'
          ? [first, second ?? 0]
          : first !== undefined
            ? [first]
            : []
      Reflect.apply(scrollByFn, this, args)
    }
  })
}

async function clearScrollCalls(page: Page): Promise<void> {
  await page.evaluate(() => {
    const win = window as ScrollRecorderWindow
    win.__asterScrollCalls = []
  })
}

async function readScrollCalls(
  page: Page,
): Promise<readonly RecordedScrollCall[]> {
  return page.evaluate(() => {
    const win = window as ScrollRecorderWindow
    return win.__asterScrollCalls ? [...win.__asterScrollCalls] : []
  })
}

async function flushScrollObservers(page: Page): Promise<void> {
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
}

type RowCallWindow = typeof window & { rowCalls: [string, number][] }

async function takeRowCalls(page: Page) {
  return page.evaluate(() => (window as RowCallWindow).rowCalls.splice(0))
}

storyTest.describe(() => {
  storyTest.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const host = window as RowCallWindow
      host.rowCalls = []
    })
    await page.setViewportSize({ width: 1440, height: 840 })
  })

  for (const view of ['grid', 'timeline'] as const) {
    storyTest(
      view + ' opened row calls @smoke',
      async ({ page, storybook }) => {
        const { grid, next, current, vertical } = await openList(
          page,
          storybook,
          view,
        )
        await settleScroll(vertical)
        await takeRowCalls(page)
        await grid.focus()
        await expect(grid).toBeFocused()
        if (view === 'timeline') {
          const pane = page.locator('[data-timeline-pane]')
          await pane.focus()
          await expect(pane).toBeFocused()
        }
        await next.focus()
        await settleScroll(vertical)
        expect(await takeRowCalls(page)).toEqual([])
        for (let index = 1; index <= 10; index++) {
          await next.press('Enter')
          await expect(current).toHaveAttribute('data-index', String(index))
          await expect(next).toBeFocused()
          const titles = (await takeRowCalls(page))
            .filter(([source]) => source === 'title')
            .map(([, row]) => row)
          expect(new Set(titles)).toEqual(new Set([index - 1, index]))
        }
      },
    )
  }
  for (const view of ['grid', 'timeline', 'lanes']) {
    for (const direction of ['horizontal', 'vertical']) {
      storyTest(
        view + ' ' + direction + ' row calls @smoke',
        async ({ page, storybook }) => {
          const timeline = view !== 'grid'
          const lanes = view === 'lanes'
          if (lanes)
            await page.goto(
              storybook +
                '/iframe.html?viewMode=story&embed=true&id=ui-timeline--people-schedule&args=theme:light;density:comfortable;locale:en',
            )
          else if (timeline)
            await linkingStory(page, storybook, 'light', 'comfortable', 'en')
          else
            await page.goto(
              storybook +
                '/iframe.html?viewMode=story&embed=true&id=ui-grid--work-items&args=theme:light;density:comfortable;locale:en',
            )
          const grid = page.getByRole('grid', {
            name: lanes ? 'People schedule' : 'Work items',
          })
          const rows = grid.locator('tbody tr[data-index]')
          await expect(rows.nth(2)).toBeVisible()
          const vertical = timeline ? page.getByTestId('timeline-scroll') : grid
          const horizontal = timeline
            ? page.getByTestId('timeline-horizontal-strip')
            : grid
          const height = await rows
            .nth(2)
            .evaluate((row) => row.getBoundingClientRect().height)
          const indices = () =>
            rows.evaluateAll((nodes) =>
              nodes.map((node) => Number(node.getAttribute('data-index'))),
            )
          await vertical.evaluate((node, h) => {
            node.scrollTop = 10 * h
          }, height)
          await settleScroll(vertical)
          if (direction === 'horizontal') {
            await horizontal.evaluate((node) => {
              node.scrollLeft += 1
            })
          }
          await settleScroll(horizontal)
          const before = await indices()
          const initial = await takeRowCalls(page)
          const sources = lanes
            ? ['lane']
            : timeline
              ? ['bar', 'grid', 'title']
              : ['grid', 'title']
          for (const source of sources)
            expect(initial).toContainEqual([source, 2])
          if (direction === 'horizontal') {
            const columns = timeline
              ? page.locator('[data-timeline-tier-lower] > div > *')
              : grid.getByRole('columnheader')
            const labels = await columns.allTextContents()
            expect(labels.length).toBeGreaterThan(1)
            const delta = await horizontal.evaluate((node) => {
              const left = node.scrollLeft
              node.scrollLeft += 1
              return node.scrollLeft - left
            })
            expect(delta).toBe(1)
            await settleScroll(horizontal)
            expect(await columns.allTextContents()).toEqual(labels)
            expect(await takeRowCalls(page)).toEqual([])
          } else {
            await vertical.evaluate(
              (node, { lanes, height }) => {
                if (!lanes) {
                  node.scrollTop += height
                  return
                }
                // Lanes have different heights. Bring one more lane into view.
                const bottom =
                  node.getBoundingClientRect().top +
                  node.clientTop +
                  node.clientHeight
                const next = Array.from(
                  node.querySelectorAll('[data-timeline-row]'),
                ).find((row) => row.getBoundingClientRect().top >= bottom)
                if (!next) throw Error('Missing next lane')
                node.scrollTop +=
                  Math.ceil(next.getBoundingClientRect().bottom - bottom) - 1
              },
              { lanes, height },
            )
            await settleScroll(vertical)
            const after = await indices()
            const entering = after.filter((index) => !before.includes(index))
            expect(entering).toEqual([Math.max(...before) + 1])
            if (!lanes)
              expect(
                before.filter((index) => !after.includes(index)),
              ).toHaveLength(1)
            const calls = await takeRowCalls(page)
            expect(calls).toHaveLength(sources.length)
            for (const source of sources)
              expect(calls).toContainEqual([source, entering[0]])
          }
        },
      )
    }
  }

  storyTest(
    'timeline selection row calls @smoke',
    async ({ page, storybook }) => {
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-timeline--editable-schedule&args=theme:light;density:comfortable;locale:en',
      )
      const grid = page.getByRole('grid', { name: 'Work items' })
      const selected = grid.getByRole('row', { selected: true })
      const checkbox = grid
        .locator('tbody tr[data-index="0"]')
        .getByRole('checkbox')
      await expect(checkbox).toBeVisible()
      await expect(checkbox).toBeInViewport()
      await expect(selected).toHaveCount(0)
      await settleScroll(page.getByTestId('timeline-scroll'))
      await takeRowCalls(page)
      await checkbox.click()
      await expect(checkbox).toBeChecked()
      await expect(selected).toHaveCount(1)
      await expect(selected).toContainText('Prepare the release plan')
      await expect(
        grid.getByRole('columnheader').first().getByRole('checkbox'),
      ).toHaveAttribute('aria-checked', 'mixed')
      await expect(
        page.getByRole('toolbar', { name: 'Bulk actions' }),
      ).toContainText('1 selected')
      await flushScrollObservers(page)
      const calls = await takeRowCalls(page)
      expect(calls).toContainEqual(['title', 0])
      for (const [, index] of calls) expect(index).toBe(0)
      expect(new Set(calls.map(([source]) => source)).size).toBe(calls.length)
    },
  )
})

storyTest.describe(() => {
  storyTest.use({ reducedMotion: 'no-preference' })

  for (const [name, check] of [
    ['drag', checkLinkDrag],
    ['scroll', checkLinkScroll],
    ['picker', checkLinkPicker],
    ['menu', checkLinkMenu],
    ['refusal', checkLinkRefusal],
  ] as const) {
    storyTest(
      'timeline linking ' + name + ' @smoke',
      async ({ page, storybook }) => {
        await linkingStory(page, storybook, 'light', 'comfortable', 'en')
        await check(page, settleScroll)
      },
    )
  }

  for (const [name, check] of [
    ['dragging', checkDragging],
    ['picking', checkPicking],
    ['proposals', checkProposals],
    ['scrolling', checkScrolling],
  ] as const) {
    storyTest(
      'timeline schedule ' + name + ' @smoke',
      async ({ page, storybook }) => {
        await scheduleStory(page, storybook, 'light', 'comfortable', 'en')
        await check(page, settleScroll)
      },
    )
  }
  for (const [name, check] of [
    ['transfers', checkTransfers],
    ['input', checkClipboardInput],
    ['late paste', checkLatePaste],
    ['single fill', checkSingleFill],
    ['resolving', checkResolving],
    ['cancellation', checkPasteCancellation],
    ['filling', checkFilling],
  ] as const) {
    storyTest(
      'grid clipboard ' + name + ' @smoke',
      async ({ page, storybook, browserName }) => {
        await page.goto(
          storybook +
            clipboardStory +
            'theme:light;density:comfortable;locale:en',
        )
        await expect(page.getByRole('grid')).toBeVisible()
        await check(page, browserName)
      },
    )
  }
  storyTest('grid tree slot @smoke', async ({ page, storybook }) => {
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-grid--tree&args=theme:dark;density:compact;locale:en',
    )
    await checkTreeSlot(page)
  })
  for (const [name, check] of [
    ['slot', checkSlot],
    ['wide slot', checkWideSlot],
    ['header', checkHeader],
    ['range', checkRowRange],
    ['unloaded', checkUnloaded],
    ['late answer', checkLateRows],
    ['new result', checkNewResult],
    ['keyboard', checkBulkKeys],
    ['menu', checkBulkMenu],
    ['busy', checkBusy],
  ] as const) {
    storyTest('grid bulk ' + name + ' @smoke', async ({ page, storybook }) => {
      await page.goto(
        storybook + bulkStory + 'theme:light;density:comfortable;locale:en',
      )
      await expect(page.getByRole('grid')).toBeVisible()
      await check(page)
    })
  }
  storyTest('timeline bulk actions @smoke', async ({ page, storybook }) => {
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-timeline--editable-schedule&args=theme:light;density:comfortable;locale:en',
    )
    await checkTimelineBulk(page)
  })
  const ranges = rangesStory + 'theme:light;density:comfortable;locale:en'
  storyTest('grid cell ranges @smoke', async ({ page, storybook }) => {
    await page.goto(storybook + ranges)
    await checkRanges(page)
  })
  storyTest('grid copying @smoke', async ({ page, browserName, storybook }) => {
    await page.goto(storybook + ranges)
    await checkCopy(page, browserName)
  })

  storyTest(
    'timeline dependency interactions @smoke',
    async ({ page, storybook }) => {
      await page.goto(dependencyStory(storybook, 'light', 'comfortable', 'en'))
      await checkDependencies(page, reach, settleScroll)
    },
  )
  storyTest(
    'grid date range interactions @smoke',
    async ({ page, storybook }) => {
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-grid--dates&args=theme:light;density:comfortable;locale:en',
      )
      await checkDateRange(page, reach, settleScroll)
    },
  )
  const pickers =
    '/iframe.html?viewMode=story&embed=true&id=ui-grid--pickers&args=theme:light;density:comfortable;locale:en'
  storyTest(
    'grid option picker interactions @smoke',
    async ({ page, browserName, storybook }) => {
      await page.goto(storybook + pickers)
      await checkOptionPickers(
        page,
        page.getByRole('grid'),
        browserName,
        reach,
        settleScroll,
      )
    },
  )
  storyTest(
    'grid person picker interactions @smoke',
    async ({ page, storybook }) => {
      await page.goto(storybook + pickers)
      await checkPersonPickers(
        page,
        page.getByRole('grid'),
        reach,
        settleScroll,
      )
    },
  )
  storyTest(
    'grid hover hint never blocks scrolling @smoke',
    async ({ page, storybook }) => {
      for (const story of ['ui-grid--work-items', 'ui-timeline--plan-gantt']) {
        await page.mouse.move(0, 0)
        await page.goto(
          storybook +
            '/iframe.html?viewMode=story&embed=true&id=' +
            story +
            '&args=theme:light;density:comfortable;locale:en',
        )
        const grid = page.getByRole('grid', { name: 'Work items' })
        const scroller =
          story === 'ui-grid--work-items'
            ? grid
            : page.getByTestId('timeline-scroll')
        const hint = page.getByRole('tooltip')
        const target = grid.locator('tbody tr[data-index="4"] th button')
        await expect(target).toBeInViewport()
        await settleScroll(scroller)
        const rowHeight = await target.evaluate((button) => {
          const row = button.closest('tr')
          if (!row) throw Error('Missing grid row')
          return row.getBoundingClientRect().height
        })
        await target.hover()
        await expect(hint).toHaveText(await target.innerText())
        const top = () => scroller.evaluate((element) => element.scrollTop)
        // Reverse direction so a hint following the anchor would cross the pointer.
        for (const [direction, count] of [
          [1, 8],
          [-1, 6],
        ] as const) {
          if (direction < 0) {
            await page.mouse.move(0, 0)
            const lower = grid.locator('tbody tr[data-index="12"] th button')
            await reach(page, lower)
            await expect(hint).toHaveText(await lower.innerText())
          }
          for (let step = 0; step < count; step++) {
            await settleScroll(scroller)
            const before = await top()
            await page.mouse.wheel(0, direction * rowHeight)
            await expect
              .poll(async () => direction * ((await top()) - before))
              .toBeGreaterThan(0)
            await expect(hint).toBeHidden()
          }
        }

        await page.mouse.move(0, 0)
        await grid.focus()
        await page.keyboard.press('Control+Home')
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('ArrowRight')
        const active = grid.locator('tbody th[data-active]')
        await expect(hint).toHaveText(await active.innerText())
        await settleScroll(scroller)
        const before = await top()
        await page.keyboard.press('PageDown')
        await page.keyboard.press('PageDown')
        await expect.poll(top).toBeGreaterThan(before)
        await settleScroll(scroller)
        await flushScrollObservers(page)
        await expect(active).toBeInViewport()
        await expect(hint).toHaveText(await active.innerText())
        await expect(hint).toBeVisible()
      }
    },
  )

  storyTest(
    'timeline hover card never blocks scrolling @smoke',
    async ({ page, storybook }) => {
      const story =
        storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-timeline--people-schedule&args=theme:light;density:comfortable;locale:zh-CN'
      const scroller = page.getByTestId('timeline-scroll')
      const strip = page.getByTestId('timeline-horizontal-strip')
      const bar = page
        .locator('[data-timeline-row][data-index="0"] [data-timeline-bar-face]')
        .first()
      const card = page.getByRole('dialog')
      const top = () => scroller.evaluate((el) => Math.round(el.scrollTop))
      const left = () => strip.evaluate((el) => Math.round(el.scrollLeft))

      // The pointer rests on a bar with its card open; every wheel must still scroll.
      for (const [read, dx, dy] of [
        [left, 40, 0],
        [top, 0, 40],
      ] as const) {
        await page.mouse.move(0, 0)
        await page.goto(story)
        await bar.hover()
        await expect(card).toBeVisible()
        for (let step = 0; step < 6; step += 1) {
          const before = await read()
          await page.mouse.wheel(dx, dy)
          await expect.poll(read).toBeGreaterThan(before)
        }
      }

      // A card opened on purpose stays open while the timeline scrolls.
      await page.mouse.move(0, 0)
      await page.goto(story)
      await page.getByRole('grid', { name: '人员排期' }).focus()
      await page.keyboard.press('Enter')
      await expect(card).toBeVisible()
      const before = await top()
      await scroller.evaluate((el) => {
        el.scrollTop += 40
      })
      await expect.poll(top).not.toBe(before)
      await page.evaluate(
        () =>
          new Promise((done) => {
            requestAnimationFrame(() => requestAnimationFrame(done))
          }),
      )
      await expect(card).not.toHaveAttribute('data-closed')
      await expect(card).toBeVisible()
    },
  )

  storyTest(
    'grid and pane outlines follow keyboard focus @smoke',
    async ({ page, storybook }) => {
      const key = (value: string) => page.keyboard.press(value)
      const expectRing = async (table: Locator, visible: boolean) => {
        await expect(table).toBeFocused()
        await expect
          .poll(() =>
            table.evaluate((element) => {
              const ring = element.nextElementSibling
              if (!ring) throw Error('Missing focus outline')
              const outline = ring.firstElementChild ?? ring
              return outline.getClientRects().length > 0
                ? getComputedStyle(outline).outlineWidth
                : '0px'
            }),
          )
          .toBe(visible ? '2px' : '0px')
      }

      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&autoplay=false&id=ui-grid--pickers&args=theme:light;density:comfortable;locale:en',
      )
      const grid = page.getByRole('grid')
      const status = grid.locator('tr[data-index="0"] [aria-colindex="3"]')
      const editor = page.getByRole('combobox', { name: 'Status' })
      await expect(status).toContainText('In progress')
      await status.click()
      await expectActive(grid, status)
      await expectRing(grid, false)
      await status.locator('[data-grid-edit-affordance]').click()
      await expect(editor).toBeFocused()
      await page.getByRole('option', { name: 'Done' }).click()
      await expect(status).toContainText('Done')
      await expectActive(grid, status)
      await expectRing(grid, false)

      await key('Tab')
      await expect(grid).not.toBeFocused()
      await key('Shift+Tab')
      await expectRing(grid, true)
      await key('p')
      await expect(editor).toBeFocused()
      await key('Enter')
      await expect(status).toContainText('In progress')
      await expectActive(grid, status)
      await expectRing(grid, true)

      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&autoplay=false&id=ui-timeline--plan-gantt&args=theme:light;density:comfortable;locale:en;grouped:true',
      )
      const table = page.getByRole('grid', { name: 'Work items' })
      const pane = page.getByRole('grid', { name: 'Plan Gantt' })
      const group = table.locator('tr[data-timeline-group]')
      await group.getByRole('button').click()
      await expectRing(table, false)
      await pane.click({ position: { x: 8, y: 8 } })
      await expectRing(pane, false)
      await key('Shift+Tab')
      await key('Shift+Tab')
      await expectRing(table, true)
      await key('Tab')
      await key('Tab')
      await expectRing(pane, true)
    },
  )

  storyTest(
    'timeline focus outline frames the visible pane @smoke',
    async ({ page, storybook }) => {
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-timeline--plan-gantt&args=theme:light;density:comfortable;locale:en',
      )
      const scroller = page.getByTestId('timeline-scroll')
      const table = page.locator('[data-split-leading] table')
      const pane = page.locator('[data-timeline-pane]')
      const top = () => scroller.evaluate((element) => element.scrollTop)
      const expectOutline = async (focused: Locator) => {
        await expect(focused).toBeFocused()
        await expect
          .poll(() =>
            focused.evaluate((element) => {
              const ring = element.nextElementSibling?.firstElementChild
              const view = element.closest('[data-timeline-scroll]')
              const owner = element.closest(
                '[data-split-leading], [data-split-trailing]',
              )
              if (!(ring instanceof HTMLElement) || !view || !owner)
                throw Error('Missing focus outline')
              const box = ring.getBoundingClientRect()
              const visible = view.getBoundingClientRect()
              const side = owner.getBoundingClientRect()
              const gaps = [
                box.top - visible.top,
                box.bottom - visible.bottom,
                box.left - side.left,
                box.right - side.right,
              ]
              // Let the outline take the pointer for a moment, to read what is painted on top.
              ring.style.pointerEvents = 'auto'
              const x = box.left + box.width / 2
              const y = box.top + box.height / 2
              const edges = [
                document.elementFromPoint(x, box.top + 1),
                document.elementFromPoint(x, box.bottom - 1),
                document.elementFromPoint(box.left + 1, y),
                document.elementFromPoint(box.right - 1, y),
              ]
              ring.style.pointerEvents = ''
              return {
                width: getComputedStyle(ring).outlineWidth,
                aligned: gaps.every((gap) => Math.abs(gap) < 1),
                onTop: edges.every((edge) => edge === ring),
              }
            }),
          )
          .toEqual({ width: '2px', aligned: true, onTop: true })
      }

      const expectFollows = async (focused: Locator) => {
        await expectOutline(focused)
        // The first row is in view already, so focus leaves the rows where they are.
        expect(await top()).toBe(0)
        for (const distance of [400, 1_000_000, 0]) {
          await scroller.evaluate((element, offset) => {
            element.scrollTop = offset
          }, distance)
          await expectOutline(focused)
        }
      }

      await page.locator('[data-split-separator]').focus()
      await page.keyboard.press('Tab')
      await expectFollows(pane)
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Shift+Tab')
      await expectFollows(table)
    },
  )

  storyTest(
    'timeline hover waits for the pointer after a scroll @smoke',
    async ({ page, storybook }) => {
      await page.clock.install()
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-timeline--people-schedule&args=theme:light;density:comfortable;locale:zh-CN',
      )
      const scroller = page.getByTestId('timeline-scroll')
      const bar = page
        .locator('[data-timeline-row][data-index="0"] [data-timeline-bar-face]')
        .first()
      const card = page.getByRole('dialog')
      const box = await bar.boundingBox()
      if (!box) throw Error('Missing timeline bar box')
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2

      // Stop time, so the scroll always lands inside the hover delay.
      await page.clock.pauseAt(new Date(Date.now() + 60_000))
      await page.mouse.move(x - 1, y)
      await page.mouse.move(x, y)
      await scroller.evaluate(
        (el) =>
          new Promise<void>((done) => {
            el.addEventListener(
              'scroll',
              () => {
                done()
              },
              { once: true },
            )
            el.scrollTop += 4
          }),
      )
      await page.clock.runFor(2000)
      await expect(card).toHaveCount(0)

      // Moving the pointer again brings the card back.
      await page.mouse.move(2, 2)
      await page.mouse.move(x - 1, y - 4)
      await page.mouse.move(x, y - 4)
      await page.clock.runFor(2000)
      await expect(card).toBeVisible()
    },
  )

  storyTest('motion @smoke', async ({ page, browserName, storybook }) => {
    await installScrollRecorder(page)

    // 1. Live usePrefersReducedMotion subscription via matchMedia('change').
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-tabs--reduced-motion',
    )
    const motionStatus = page.getByRole('status')
    await expect(motionStatus).toHaveText('Standard motion')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(motionStatus).toHaveText('Reduced motion')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(motionStatus).toHaveText('Standard motion')

    // 2. Grid chrome tokens (chevron, sort arrow, header trigger, resize handle) + data-surface scroll check.
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-grid--grouped&args=theme:light;density:comfortable;locale:en',
    )
    const groupedGrid = page.getByRole('grid')
    await expect(groupedGrid).toBeVisible()
    const tokens = await readMotionTokens(page)
    await page.mouse.move(0, 0)
    const gridMotion = await page.evaluate(() => {
      const chevron = document.querySelector('[data-grid-chevron]')
      const sort = document.querySelector('[data-grid-sort]')
      const trigger = document.querySelector('[data-grid-menu-trigger]')
      const resize = document.querySelector('thead [data-grid-resize]')
      if (!chevron || !sort || !trigger || !resize) return null
      const c = getComputedStyle(chevron)
      const s = getComputedStyle(sort)
      const t = getComputedStyle(trigger)
      const r = getComputedStyle(resize)
      return {
        chevronProp: c.transitionProperty,
        chevronDur: c.transitionDuration,
        chevronEase: c.transitionTimingFunction,
        chevronRotate: c.rotate,
        hasChevronDown: Boolean(
          document.querySelector('svg.lucide-chevron-down'),
        ),
        sortProp: s.transitionProperty,
        sortDur: s.transitionDuration,
        sortEase: s.transitionTimingFunction,
        sortRotate: s.rotate,
        triggerProp: t.transitionProperty,
        triggerDur: t.transitionDuration,
        resizeProp: r.transitionProperty,
        resizeDur: r.transitionDuration,
        resizeDelay: r.transitionDelay,
      }
    })
    if (!gridMotion) throw Error('Missing grid chrome motion elements')
    expect(gridMotion.hasChevronDown).toBe(false)
    expect(splitProperties(gridMotion.chevronProp)).toContain('rotate')
    expect(splitProperties(gridMotion.chevronProp)).not.toContain('all')
    expect(everyTimeToken(gridMotion.chevronDur, tokens.durationBase)).toBe(
      true,
    )
    expect(everyTimeToken(gridMotion.chevronEase, tokens.easeEnter)).toBe(true)
    expect(gridMotion.chevronRotate).toBe('90deg')
    expect(splitProperties(gridMotion.sortProp)).toContain('rotate')
    expect(splitProperties(gridMotion.sortProp)).not.toContain('all')
    expect(everyTimeToken(gridMotion.sortDur, tokens.durationFast)).toBe(true)
    expect(everyTimeToken(gridMotion.sortEase, tokens.easeEnter)).toBe(true)
    expect(gridMotion.sortRotate).toBe('180deg')
    expect(splitProperties(gridMotion.triggerProp)).toEqual(['opacity'])
    expect(everyTimeToken(gridMotion.triggerDur, tokens.durationFast)).toBe(
      true,
    )
    expect(splitProperties(gridMotion.resizeProp)).toContain('background-color')
    expect(splitProperties(gridMotion.resizeProp)).not.toContain('all')
    expect(everyTimeToken(gridMotion.resizeDur, tokens.durationFast)).toBe(true)
    expect(everyTimeToken(gridMotion.resizeDelay, '0s')).toBe(true)

    // Toggling group rotates single ChevronRight from 90deg to none.
    const firstGroupToggle = groupedGrid
      .locator('tbody tr')
      .first()
      .getByRole('button')
    await firstGroupToggle.click()
    await expect(firstGroupToggle).toHaveAttribute('aria-expanded', 'false')
    const collapsedChevronRotate = await groupedGrid
      .locator('tbody tr')
      .first()
      .locator('[data-grid-chevron]')
      .evaluate((el) => {
        for (const anim of el.getAnimations()) anim.finish()
        return getComputedStyle(el).rotate
      })
    expect(collapsedChevronRotate).toBe('none')

    // Touch / coarse pointer device check: header menu trigger rests visible (opacity 1) without hover.
    if (browserName !== 'firefox') {
      const touchContext = await page
        .context()
        .browser()
        ?.newContext({
          hasTouch: true,
          isMobile: true,
          viewport: { width: 800, height: 600 },
        })
      if (!touchContext) throw Error('Missing browser instance for touch probe')
      try {
        const touchPage = await touchContext.newPage()
        await touchPage.goto(
          storybook +
            '/iframe.html?viewMode=story&embed=true&id=ui-grid--work-items&args=theme:light;density:comfortable;locale:en',
        )
        const touchTrigger = touchPage
          .locator('[data-grid-menu-trigger]')
          .first()
        await expect(touchTrigger).toBeVisible()
        await expect(touchTrigger).toHaveCSS('opacity', '1')
      } finally {
        await touchContext.close()
      }
    }

    // Data-surface check on Grid (10k rows): 0s transition-duration and zero animations inside rows/cells during scroll.
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-grid--work-items&args=theme:light;density:comfortable;locale:en',
    )
    await expect(page.getByRole('grid')).toBeVisible()
    await page.mouse.move(0, 0)
    const gridDataSurface = await page.evaluate(async () => {
      const table = document.querySelector('table[role="grid"]')
      if (!(table instanceof HTMLElement)) return null
      const waitFrame = () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            resolve()
          })
        })
      const badDurations: string[] = []
      const badAnimations: string[] = []
      for (const offset of [0, 320, 1600, 4800]) {
        table.scrollTop = offset
        table.scrollLeft = offset === 1600 ? 360 : 0
        await waitFrame()
        for (const el of table.querySelectorAll(
          'tbody tr, tbody td, tbody th',
        )) {
          const dur = getComputedStyle(el).transitionDuration
          if (dur !== '0s') badDurations.push(el.localName + ':' + dur)
        }
        for (const anim of document.getAnimations()) {
          const target =
            anim.effect instanceof KeyframeEffect ? anim.effect.target : null
          if (
            target instanceof Element &&
            target.closest('tbody tr, tbody td, tbody th')
          )
            badAnimations.push(target.localName)
        }
      }
      return { badDurations, badAnimations }
    })
    expect(gridDataSurface).toEqual({ badDurations: [], badAnimations: [] })

    // 3. Timeline chrome tokens (split separator, segmented tabs indicator), hover-intent (< 250ms), and data-surface scroll check.
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-timeline--plan-gantt&args=theme:light;density:comfortable;locale:en',
    )
    await expect(page.getByRole('grid', { name: 'Plan Gantt' })).toBeVisible()
    await page.mouse.move(0, 0)
    const timelineChrome = await page.evaluate(() => {
      const sep = document.querySelector('[data-split-separator]')
      const ind = document.querySelector('[data-tabs-indicator]')
      if (!sep || !ind) return null
      const s = getComputedStyle(sep)
      const i = getComputedStyle(ind)
      return {
        sepProp: s.transitionProperty,
        sepDur: s.transitionDuration,
        sepDelay: s.transitionDelay,
        sepBg: s.backgroundColor,
        indProp: i.transitionProperty,
        indDur: i.transitionDuration,
        indEase: i.transitionTimingFunction,
        indLeft: ind.getBoundingClientRect().left,
      }
    })
    if (!timelineChrome) throw Error('Missing timeline chrome motion elements')
    expect(splitProperties(timelineChrome.sepProp)).toContain(
      'background-color',
    )
    expect(splitProperties(timelineChrome.sepProp)).not.toContain('all')
    expect(everyTimeToken(timelineChrome.sepDur, tokens.durationFast)).toBe(
      true,
    )
    expect(everyTimeToken(timelineChrome.sepDelay, '0s')).toBe(true)
    expect(timelineChrome.sepBg).toBe('rgba(0, 0, 0, 0)')
    expect(splitProperties(timelineChrome.indProp)).toEqual([
      'translate',
      'width',
    ])
    expect(everyTimeToken(timelineChrome.indDur, tokens.durationBase)).toBe(
      true,
    )
    expect(everyTimeToken(timelineChrome.indEase, tokens.easeEnter)).toBe(true)

    // Hover-intent: deterministic Web Animations API inspection of delay-intent vs immediate focus highlight.
    const splitSep = page.locator('[data-split-separator]')
    await splitSep.evaluate(
      (el, expected) => {
        type HoverSample = {
          readonly delay: number
          readonly duration: number
          readonly beforeDelayAlpha: number
          readonly finalAlpha: number
        }
        const host = el as HTMLElement & {
          __hoverSample?: HoverSample | null
          __captureHover?: () => HoverSample | null
        }
        const readAlpha = (color: string) => {
          const canvas = document.createElement('canvas')
          canvas.width = 1
          canvas.height = 1
          const ctx = canvas.getContext('2d')
          if (!ctx) throw Error('Missing 2d context')
          ctx.fillStyle = color
          ctx.fillRect(0, 0, 1, 1)
          return ctx.getImageData(0, 0, 1, 1).data[3] ?? 0
        }
        const capture = (): HoverSample | null => {
          if (host.__hoverSample) return host.__hoverSample
          const bgAnim = el
            .getAnimations()
            .find(
              (anim) =>
                'transitionProperty' in anim &&
                anim.transitionProperty === 'background-color',
            )
          if (!bgAnim || !(bgAnim.effect instanceof KeyframeEffect)) return null
          const timing = bgAnim.effect.getTiming()
          const delay = typeof timing.delay === 'number' ? timing.delay : -1
          const duration =
            typeof timing.duration === 'number' ? timing.duration : -1
          bgAnim.pause()
          bgAnim.currentTime = Math.max(0, expected.delayMs - 1)
          const beforeDelayAlpha = readAlpha(
            getComputedStyle(el).backgroundColor,
          )
          bgAnim.currentTime = expected.delayMs + expected.durationMs
          const finalAlpha = readAlpha(getComputedStyle(el).backgroundColor)
          const sample: HoverSample = {
            delay,
            duration,
            beforeDelayAlpha,
            finalAlpha,
          }
          host.__hoverSample = sample
          el.removeEventListener('mouseenter', onPointer)
          el.removeEventListener('mousemove', onPointer)
          return sample
        }
        const onPointer = () => {
          capture()
        }
        host.__hoverSample = null
        host.__captureHover = capture
        el.addEventListener('mouseenter', onPointer, { passive: true })
        el.addEventListener('mousemove', onPointer, { passive: true })
      },
      { delayMs: tokens.delayIntentMs, durationMs: tokens.durationFastMs },
    )
    await splitSep.hover()
    const hoverIntent = await splitSep.evaluate((el) => {
      const host = el as HTMLElement & {
        __captureHover?: () => {
          readonly delay: number
          readonly duration: number
          readonly beforeDelayAlpha: number
          readonly finalAlpha: number
        } | null
      }
      return host.__captureHover ? host.__captureHover() : null
    })
    await page.mouse.move(0, 0)
    const restedAlpha = await splitSep.evaluate((el) => {
      for (const anim of el.getAnimations()) anim.cancel()
      for (const anim of el.getAnimations()) anim.finish()
      const canvas = document.createElement('canvas')
      canvas.width = 1
      canvas.height = 1
      const ctx = canvas.getContext('2d')
      if (!ctx) throw Error('Missing 2d context')
      ctx.fillStyle = getComputedStyle(el).backgroundColor
      ctx.fillRect(0, 0, 1, 1)
      return ctx.getImageData(0, 0, 1, 1).data[3] ?? 0
    })
    expect(hoverIntent).not.toBeNull()
    expect(hoverIntent?.delay).toBe(tokens.delayIntentMs)
    expect(hoverIntent?.duration).toBe(tokens.durationFastMs)
    expect(hoverIntent?.beforeDelayAlpha).toBe(0)
    expect(hoverIntent?.finalAlpha ?? 0).toBeGreaterThan(40)
    expect(restedAlpha).toBe(0)
    await splitSep.focus()
    const focusedSep = await splitSep.evaluate((el) => {
      const bgAnimations = el
        .getAnimations()
        .filter(
          (anim) =>
            'transitionProperty' in anim &&
            anim.transitionProperty === 'background-color',
        ).length
      const canvas = document.createElement('canvas')
      canvas.width = 1
      canvas.height = 1
      const ctx = canvas.getContext('2d')
      if (!ctx) throw Error('Missing 2d context')
      const style = getComputedStyle(el)
      ctx.fillStyle = style.backgroundColor
      ctx.fillRect(0, 0, 1, 1)
      return {
        alpha: ctx.getImageData(0, 0, 1, 1).data[3] ?? 0,
        bgAnimations,
        prop: style.transitionProperty,
      }
    })
    expect(focusedSep.bgAnimations).toBe(0)
    expect(focusedSep.prop).toBe('none')
    expect(focusedSep.alpha).toBe(hoverIntent?.finalAlpha)

    // Segmented Tabs indicator moves to active tab.
    const timelineTab = page.getByRole('tab', { name: 'Timeline', exact: true })
    await timelineTab.click()
    await expect(timelineTab).toHaveAttribute('aria-selected', 'true')
    const indicatorAligned = await page.evaluate(() => {
      const indEl = document.querySelector('[data-tabs-indicator]')
      const activeEl = document.querySelector(
        '[role="tab"][aria-selected="true"]',
      )
      if (!indEl || !activeEl) return false
      for (const anim of indEl.getAnimations()) anim.finish()
      const ind = indEl.getBoundingClientRect()
      const active = activeEl.getBoundingClientRect()
      return (
        Math.abs(ind.left - active.left) <= 1 &&
        Math.abs(ind.width - active.width) <= 1
      )
    })
    expect(indicatorAligned).toBe(true)

    // Data-surface check on Timeline lanes & bars while scrolling vertically and horizontally.
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-timeline--people-schedule&args=theme:light;density:comfortable;locale:en;todayPreset:middle',
    )
    await expect(
      page.getByRole('grid', { name: 'People schedule' }),
    ).toBeVisible()
    await page.mouse.move(0, 0)
    const timelineDataSurface = await page.evaluate(async () => {
      const scroller = document.querySelector('[data-testid="timeline-scroll"]')
      const strip = document.querySelector(
        '[data-testid="timeline-horizontal-strip"]',
      )
      if (!(scroller instanceof HTMLElement) || !(strip instanceof HTMLElement))
        return null
      const waitFrame = () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            resolve()
          })
        })
      const badDurations: string[] = []
      const badAnimations: string[] = []
      const selector =
        '[data-timeline-row], [data-lane-header], [data-timeline-bar], [data-timeline-bar-face]'
      for (const [top, left] of [
        [0, 0],
        [240, 200],
        [960, 640],
        [0, 0],
      ] as const) {
        scroller.scrollTop = top
        strip.scrollLeft = left
        await waitFrame()
        for (const el of document.querySelectorAll(selector)) {
          const dur = getComputedStyle(el).transitionDuration
          if (dur !== '0s') badDurations.push(el.localName + ':' + dur)
        }
        for (const anim of document.getAnimations()) {
          const target =
            anim.effect instanceof KeyframeEffect ? anim.effect.target : null
          if (target instanceof Element && target.closest(selector))
            badAnimations.push(target.localName)
        }
      }
      return { badDurations, badAnimations }
    })
    expect(timelineDataSurface).toEqual({ badDurations: [], badAnimations: [] })

    // 4. Smooth navigation contract in no-preference: Today button & cluster chooser call scrollTo with behavior: 'smooth' and exact left,
    // while keyboard focus reveal never uses 'smooth'.
    const middleStrip = page.getByTestId('timeline-horizontal-strip')
    const vpWidth = await page
      .getByTestId('timeline-viewport')
      .evaluate((el) => el.clientWidth)
    const expectedTodayLeft = Math.round(45 * 40 + 20 - vpWidth / 2)
    await clearScrollCalls(page)
    await page.getByRole('button', { name: 'Today' }).click()
    await expect
      .poll(() => middleStrip.evaluate((el) => el.scrollLeft))
      .toBe(expectedTodayLeft)
    await flushScrollObservers(page)
    const todayCalls = await readScrollCalls(page)
    expect(
      todayCalls.filter((call) => call.options.behavior === 'smooth'),
    ).toEqual([
      {
        target: 'timeline-horizontal-strip',
        options: { left: expectedTodayLeft, behavior: 'smooth' },
      },
    ])
    expect(todayCalls[0]).toEqual({
      target: 'timeline-horizontal-strip',
      options: { left: expectedTodayLeft, behavior: 'smooth' },
    })
    expect(
      todayCalls.every(
        (call) =>
          call.target === 'timeline-horizontal-strip' &&
          call.options.left === expectedTodayLeft,
      ),
    ).toBe(true)

    // Keyboard reveal in no-preference MUST stay instant (records no 'smooth' call): active bar is p0-a (x = 80..360), currently offscreen left.
    const peopleTable = page.getByRole('grid', { name: 'People schedule' })
    await clearScrollCalls(page)
    await peopleTable.focus()
    const keyboardCalls = await readScrollCalls(page)
    expect(keyboardCalls.length).toBeGreaterThan(0)
    expect(
      keyboardCalls.some((call) => call.options.behavior === 'smooth'),
    ).toBe(false)
    expect(keyboardCalls).toEqual([
      {
        target: 'timeline-horizontal-strip',
        options: { left: 80, behavior: 'auto' },
      },
    ])
    expect(await middleStrip.evaluate((el) => el.scrollLeft)).toBe(80)

    // Cluster chooser pick on scrollable Week scale (lane 1 milestones at center 430 -> smooth scroll from 0).
    await page.setViewportSize({ width: 800, height: 600 })
    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-timeline--scales&args=theme:light;density:comfortable;locale:en',
    )
    const scalesStrip = page.getByTestId('timeline-horizontal-strip')
    await expect(scalesStrip).toBeVisible()
    const scalesVpWidth = await page
      .getByTestId('timeline-viewport')
      .evaluate((el) => el.clientWidth)
    const expectedClusterTarget = Math.max(
      0,
      Math.round(21 * 20 + 10 - scalesVpWidth / 2),
    )
    expect(expectedClusterTarget).toBeGreaterThan(80)
    await page
      .locator('[data-timeline-row][data-index="1"]')
      .getByRole('button', { name: '2 overlapping items' })
      .click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await clearScrollCalls(page)
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Review team permissions/ })
      .click()
    await expect
      .poll(() => scalesStrip.evaluate((el) => el.scrollLeft))
      .toBe(expectedClusterTarget)
    await flushScrollObservers(page)
    const clusterCalls = await readScrollCalls(page)
    expect(
      clusterCalls.filter((call) => call.options.behavior === 'smooth'),
    ).toEqual([
      {
        target: 'timeline-horizontal-strip',
        options: { left: expectedClusterTarget, behavior: 'smooth' },
      },
    ])
    expect(clusterCalls[0]).toEqual({
      target: 'timeline-horizontal-strip',
      options: { left: expectedClusterTarget, behavior: 'smooth' },
    })
    expect(
      clusterCalls.every(
        (call) =>
          call.target === 'timeline-horizontal-strip' &&
          call.options.left === expectedClusterTarget,
      ),
    ).toBe(true)

    // 5. Skeleton pulse & overlay entry transitions in no-preference.
    await page.goto(
      storybook + '/iframe.html?viewMode=story&embed=true&id=ui-skeleton--all',
    )
    const skeletonAnim = await page
      .locator('section[aria-busy="true"] [aria-hidden="true"]')
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el)
        return { name: s.animationName, duration: s.animationDuration }
      })
    expect(skeletonAnim).toEqual({
      name: tokens.pulseName,
      duration: tokens.pulseDuration,
    })

    await page.goto(
      storybook +
        '/iframe.html?viewMode=story&embed=true&id=ui-menu--initially-open',
    )
    const menuStyle = await page.getByRole('menu').evaluate((el) => {
      const s = getComputedStyle(el)
      return {
        prop: s.transitionProperty,
        dur: s.transitionDuration,
        ease: s.transitionTimingFunction,
      }
    })
    expect(splitProperties(menuStyle.prop)).toEqual(['opacity', 'scale'])
    expect(everyTimeToken(menuStyle.dur, tokens.durationBase)).toBe(true)
    expect(everyTimeToken(menuStyle.ease, tokens.easeEnter)).toBe(true)
  })

  storyTest.describe(() => {
    storyTest.use({ reducedMotion: 'reduce' })

    storyTest('motion-reduce @smoke', async ({ page, storybook }) => {
      await installScrollRecorder(page)

      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-tabs--reduced-motion',
      )
      await expect(page.getByRole('status')).toHaveText('Reduced motion')
      const reducedTokens = await readMotionTokens(page)

      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-grid--grouped&args=theme:light;density:comfortable;locale:en',
      )
      await expect(page.getByRole('grid')).toBeVisible()
      const gridReduced = await page.evaluate(() => {
        const chevron = document.querySelector('[data-grid-chevron]')
        const sort = document.querySelector('[data-grid-sort]')
        const trigger = document.querySelector('[data-grid-menu-trigger]')
        const resize = document.querySelector('thead [data-grid-resize]')
        if (!chevron || !sort || !trigger || !resize) return null
        return [chevron, sort, trigger, resize].map(
          (el) => getComputedStyle(el).transitionDuration,
        )
      })
      expect(gridReduced).toEqual(['0s', '0s', '0s', '0s'])

      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-timeline--plan-gantt&args=theme:light;density:comfortable;locale:en',
      )
      await expect(page.getByRole('grid', { name: 'Plan Gantt' })).toBeVisible()
      await page.locator('[data-split-separator]').hover()
      const timelineReduced = await page.evaluate(() => {
        const sep = document.querySelector('[data-split-separator]')
        const ind = document.querySelector('[data-tabs-indicator]')
        if (!sep || !ind) return null
        const s = getComputedStyle(sep)
        const i = getComputedStyle(ind)
        return {
          sepDur: s.transitionDuration,
          sepDelay: s.transitionDelay,
          indDur: i.transitionDuration,
        }
      })
      expect(timelineReduced).toEqual({
        sepDur: '0s',
        sepDelay: '0s',
        indDur: '0s',
      })

      // Skeleton static under reduce.
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-skeleton--all',
      )
      const reducedSkeleton = await page
        .locator('section[aria-busy="true"] [aria-hidden="true"]')
        .first()
        .evaluate((el) => getComputedStyle(el).animationName)
      expect(reducedSkeleton).toBe('none')

      // Overlays degrade to opacity-only fade under reduce.
      for (const [story, role] of [
        ['ui-menu--initially-open', 'menu'],
        ['ui-popover--initially-open', 'dialog'],
      ] as const) {
        await page.goto(
          storybook + '/iframe.html?viewMode=story&embed=true&id=' + story,
        )
        const overlayReduced = await page.getByRole(role).evaluate((el) => {
          const s = getComputedStyle(el)
          return { prop: s.transitionProperty, dur: s.transitionDuration }
        })
        expect(splitProperties(overlayReduced.prop)).toEqual(['opacity'])
        expect(
          everyTimeToken(overlayReduced.dur, reducedTokens.durationFast),
        ).toBe(true)
      }

      // Today button, keyboard reveal & cluster chooser under reduce: record 'auto' or 'instant' (never 'smooth') and land in a single step.
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-timeline--people-schedule&args=theme:light;density:comfortable;locale:en;todayPreset:middle',
      )
      const middleStrip = page.getByTestId('timeline-horizontal-strip')
      await expect(middleStrip).toBeVisible()
      const vpWidth = await page
        .getByTestId('timeline-viewport')
        .evaluate((el) => el.clientWidth)
      const expectedTodayLeft = Math.round(45 * 40 + 20 - vpWidth / 2)
      await clearScrollCalls(page)
      await page.getByRole('button', { name: 'Today' }).click()
      expect(await middleStrip.evaluate((el) => el.scrollLeft)).toBe(
        expectedTodayLeft,
      )
      const todayReducedCalls = await readScrollCalls(page)
      expect(todayReducedCalls).toHaveLength(1)
      expect(todayReducedCalls[0]?.target).toBe('timeline-horizontal-strip')
      expect(todayReducedCalls[0]?.options.left).toBe(expectedTodayLeft)
      expect(['auto', 'instant']).toContain(
        todayReducedCalls[0]?.options.behavior,
      )
      expect(todayReducedCalls[0]?.options.behavior).not.toBe('smooth')

      await flushScrollObservers(page)
      const peopleTable = page.getByRole('grid', { name: 'People schedule' })
      await clearScrollCalls(page)
      await peopleTable.focus()
      expect(await middleStrip.evaluate((el) => el.scrollLeft)).toBe(80)
      const keyboardReducedCalls = await readScrollCalls(page)
      expect(keyboardReducedCalls).toHaveLength(1)
      expect(
        keyboardReducedCalls.some((call) => call.options.behavior === 'smooth'),
      ).toBe(false)
      expect(keyboardReducedCalls[0]).toEqual({
        target: 'timeline-horizontal-strip',
        options: { left: 80, behavior: 'auto' },
      })

      await page.setViewportSize({ width: 800, height: 600 })
      await page.goto(
        storybook +
          '/iframe.html?viewMode=story&embed=true&id=ui-timeline--scales&args=theme:light;density:comfortable;locale:en',
      )
      const scalesStrip = page.getByTestId('timeline-horizontal-strip')
      await expect(scalesStrip).toBeVisible()
      const scalesVpWidth = await page
        .getByTestId('timeline-viewport')
        .evaluate((el) => el.clientWidth)
      const expectedClusterTarget = Math.max(
        0,
        Math.round(21 * 20 + 10 - scalesVpWidth / 2),
      )
      await page
        .locator('[data-timeline-row][data-index="1"]')
        .getByRole('button', { name: '2 overlapping items' })
        .click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await clearScrollCalls(page)
      await page
        .getByRole('dialog')
        .getByRole('button', {
          name: /Review team permissions/,
        })
        .click()
      const clusterReducedCalls = await readScrollCalls(page)
      expect(clusterReducedCalls).toHaveLength(1)
      expect(clusterReducedCalls[0]?.target).toBe('timeline-horizontal-strip')
      expect(clusterReducedCalls[0]?.options.left).toBe(expectedClusterTarget)
      expect(['auto', 'instant']).toContain(
        clusterReducedCalls[0]?.options.behavior,
      )
      expect(clusterReducedCalls[0]?.options.behavior).not.toBe('smooth')
      expect(await scalesStrip.evaluate((el) => el.scrollLeft)).toBe(
        expectedClusterTarget,
      )
    })
  })
})
