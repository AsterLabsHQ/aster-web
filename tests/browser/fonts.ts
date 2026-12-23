import { expect, type Locator, type Page, type Request } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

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

const fontRoutes = new WeakSet<Page>()

// Pages take their fonts from the test, so no picture depends on the machine.
export async function pinFonts(page: Page) {
  if (!fontRoutes.has(page)) {
    fontRoutes.add(page)
    await page.route('**/fonts/*', (r) =>
      r.fulfill({ path: fontRoot + 'files/' + basename(r.request().url()) }),
    )
    await page.route('**/test-fonts.css', (route) =>
      route.fulfill({ contentType: 'text/css', body: styles }),
    )
  }
  const linked = await page.evaluate(
    () => document.querySelector('link[href="/test-fonts.css"]') !== null,
  )
  if (!linked) await page.addStyleTag({ url: '/test-fonts.css' })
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

export async function checkFonts(root: Locator, sample: Locator) {
  await expect(sample).toHaveCSS(
    'font-family',
    /^["']?Inter Variable["']?,\s*["']?Noto Sans SC["']?,\s*sans-serif$/,
  )
  const failed = new Set<string>()
  const record = (request: Request) => {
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
