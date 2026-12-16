import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import tailwind from '@tailwindcss/vite'
import { parsers as postcss } from 'prettier/plugins/postcss'
import { createHash } from 'node:crypto'
import { build, normalizePath } from 'vite'
import { entryTags, json, read, sources } from '../deps/source.mjs'
import { entryPoint } from '../conflicts/check.mjs'
import { layout } from './classes.mjs'
import { scan } from './policy.mjs'
import { previewLink, verifyStyles } from '../../tests/css/mutations.mjs'

const stylesheet = read(entryPoint)
const parseCSS = (text) => postcss.css.parse(text, { parser: 'css' })
const atRules = (await parseCSS(stylesheet)).nodes.filter(
  (n) => n.type === 'css-atrule',
)
const rules = (name) => atRules.filter((n) => n.name === name)
const source = /@source\s+["']\.\.\/\.\.\/tokens\/src["'];/
assert.deepEqual(
  rules('import').map((n) => n.params.text.replaceAll('"', "'")),
  ["'tailwindcss' source(none)", "'@aster/tokens/theme.css'"],
)
assert.deepEqual(
  rules('source').map((n) => n.params.replaceAll('"', "'")),
  [
    "'./'",
    "'../../tokens/src'",
    "'../../../apps/web/src'",
    "'../../../domains/*/src/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'",
  ],
)

function check(entry, names, tokens) {
  const absent = [...tokens].filter((t) => !/^hover:/.test(t) && !names.has(t))
  if (absent.length)
    throw Error('CSS-MISSING ' + entry + ' ' + absent.join(', '))
  return new Set([...tokens, ...names])
}
async function selectors(css) {
  const names = new Set()
  function traverse(n) {
    if (n.type === 'css-atrule' && n.name === 'import')
      throw Error('CSS-EXTERNAL inline build imports')
    if (n.type === 'css-rule' && n.nodes.some((x) => x.type === 'css-decl')) {
      for (const { nodes } of n.selector.nodes) {
        const [part, state] = nodes
        if (part.type !== 'selector-class') continue
        const token = part.value.replaceAll('\\', '')
        if (
          nodes.length === 1 ||
          (nodes.length === 2 &&
            state.type === 'selector-attribute' &&
            ((token.startsWith('aria-invalid:') &&
              state.attribute === 'aria-invalid' &&
              state.value === 'true') ||
              (token.startsWith('data-disabled:') &&
                state.attribute === 'data-disabled' &&
                !state.operator)))
        )
          names.add(token)
      }
    }
    if (
      n.type === 'css-root' ||
      (n.type === 'css-atrule' && n.name === 'layer')
    )
      for (const child of n.nodes ?? []) traverse(child)
  }
  traverse(await parseCSS(css))
  return names
}

async function linked(entry, load, manifest) {
  const tags = await entryTags(load(entry), (at) => `CSS-BASE ${entry} ${at}`)
  // Storybook embeds its font faces and preview shell CSS in the template.
  const preview = new Set([
    'e1b9d593f682e8531e17e994a50475277d1177f05e946c397684b9a5bfd7400b',
    '1847ef560f040914df56fff27b2c9ffdd602c2b82b39db04fa1bab73c018dd20',
  ])
  const styles = []
  const names = new Set()
  const links = new Set(),
    scripts = new Set()
  function asset(path) {
    assert.match(path, /^(?:\.\/|\/)?assets\/[\w.-]+$/, 'CSS-ENTRY ' + entry)
    return path.replace(/^\.?\//, '')
  }
  for (const { node, name, attrs, at } of tags) {
    if (name === 'style') {
      const css = node.children.map((c) => c.value).join('')
      if (
        entry !== 'iframe.html' ||
        node.attrs.length ||
        !preview.delete(createHash('sha256').update(css).digest('hex'))
      )
        throw Error('CSS-STYLE ' + entry + ' ' + at)
      styles.push(css)
    }
    if (name === 'link') {
      const path = asset(attrs.href)
      const preload = entry === 'iframe.html' && attrs.rel === 'modulepreload'
      if (
        (preload
          ? !path.endsWith('.js')
          : attrs.rel !== 'stylesheet' || !path.endsWith('.css')) ||
        ('type' in attrs && (preload || attrs.type !== 'text/css')) ||
        ('crossorigin' in attrs &&
          ![null, '', 'anonymous'].includes(attrs.crossorigin)) ||
        Object.keys(attrs).length !== node.attrs.length ||
        links.has(path) ||
        Object.keys(attrs).some(
          (k) => !['rel', 'href', 'type', 'crossorigin'].includes(k),
        )
      )
        throw Error('CSS-LINK ' + entry + ' ' + path)
      const file = load(path)
      assert.ok(file?.length, 'CSS-ENTRY ' + path)
      if (!preload) {
        links.add(path)
        styles.push(file)
        for (const name of await selectors(file))
          if (entry !== 'iframe.html' || !name.startsWith('sb-'))
            names.add(name)
      }
    }
    if (
      name === 'script' &&
      attrs.type === 'module' &&
      attrs.src?.includes('assets/')
    ) {
      const path = asset(attrs.src)
      assert.ok(load(path).length, 'CSS-ENTRY ' + path)
      scripts.add(path)
    }
  }
  assert.ok(links.size && scripts.size, 'CSS-ENTRY ' + entry)
  if (manifest) {
    const seen = new Set()
    const expected = new Set()
    function visit(key) {
      if (seen.has(key)) return
      seen.add(key)
      const chunk = manifest[key]
      assert.ok(chunk && load(chunk.file)?.length, 'CSS-ENTRY ' + key)
      for (const css of chunk.css ?? []) expected.add(css)
      for (const child of chunk.imports ?? []) visit(child)
    }
    assert.equal(manifest[entry].isEntry, true)
    const script = new Set([manifest[entry].file])
    assert.deepEqual(scripts, script, 'CSS-SCRIPT ' + entry)
    visit(entry)
    assert.deepEqual(links, expected, 'CSS-LINKS ' + entry)
  }
  return { names, styles }
}

const inventory = json('packages/tokens/src/tokens.json')
const shadow = 'box-shadow:' + '0 0 #0000,'.repeat(4)
const defaults = {
  static: 'position:static',
  container: 'width:100%;max-width:80rem',
  outline: 'outline-style:solid;outline-width:1px',
  grid: 'display:grid',
  flex: 'display:flex',
  'flex-col': 'flex-direction:column',
  'flex-wrap': 'flex-wrap:wrap',
  'items-center': 'align-items:center',
  'justify-between': 'justify-content:space-between',
  'place-items-center': 'place-items:center',
  'min-w-0': 'min-width:0',
  'w-full': 'width:100%',
  'w-11/12': 'width:91.6667%',
  'min-h-dvh': 'min-height:100dvh',
  'max-w-sm': 'max-width:24rem',
  'max-w-md': 'max-width:28rem',
  fixed: 'position:fixed',
  'inset-0': 'inset:0',
  'top-1/2': 'top:50%',
  'left-1/2': 'left:50%',
  '-translate-x-1/2': 'translate:-50% 0',
  '-translate-y-1/2': 'translate:0 -50%',
  'cursor-pointer': 'cursor:pointer',
  'cursor-not-allowed': 'cursor:not-allowed',
  'opacity-60': 'opacity:.6',
  'rounded-2xl': 'border-radius:1rem',
  'rounded-lg': 'border-radius:.5rem',
  border: 'border-style:solid;border-width:1px',
  'text-4xl': 'font-size:2.25rem;line-height:2.5rem',
  'text-base': 'font-size:1rem;line-height:1.5rem',
  'text-sm': 'font-size:.875rem;line-height:1.25rem',
  'text-xl': 'font-size:1.25rem;line-height:1.75rem',
  'leading-relaxed': 'line-height:1.625',
  'font-semibold': 'font-weight:600',
  'font-medium': 'font-weight:500',
  'tracking-tight': 'letter-spacing:-.025em',
  'shadow-sm': shadow + '0 1px 3px 0 #0000001a,0 1px 2px -1px #0000001a',
  'shadow-lg': shadow + '0 10px 15px -3px #0000001a,0 4px 6px -4px #0000001a',
}

function declaration(name, index, size) {
  const { palette, spacingRem } = inventory
  if (name === 'h-(--row-h)') return 'height:' + size + 'px'
  if (name === 'size-(--row-h)')
    return 'height:' + size + 'px;width:' + size + 'px'

  const space = /^(gap|[pm][xytrbl]?)-(\d+)$/.exec(name)
  if (space) {
    const [, family, n] = space
    const key = { p: 'padding', m: 'margin', g: 'gap' }[family[0]]
    const sides = ['inline', 'block', 'top', 'right', 'bottom', 'left']
    const side = sides['xytrbl'.indexOf(family[1])]
    return key + (side ? '-' + side : '') + ':' + Number(n) * spacingRem + 'rem'
  }
  const match = /^(bg|text|border)-([\w-]+)(?:\/(\d+))?$/.exec(name)
  if (!match || !Object.hasOwn(palette, match[2]))
    return Object.hasOwn(defaults, name) ? defaults[name] : undefined
  const [, channel, role, alpha] = match
  const color = palette[role][index]
  const key = { bg: 'background-color', text: 'color', border: 'border-color' }[
    channel
  ]
  const opacity = `color-mix(in oklab,${color} ${alpha}%,transparent)`
  return key + ':' + (alpha ? opacity : color)
}

function cases(entry, tokens) {
  const result = []
  for (const [index, theme] of ['light', 'dark'].entries())
    for (const [density, size] of Object.entries(inventory.rows)) {
      const assertions = []
      for (const token of tokens) {
        const [, variant, name] =
          /^(?:(hover|data-disabled|aria-invalid):)?(.+)$/.exec(token)
        const css = declaration(name, index, size)
        if (!css) throw Error(`CSS-UNCOVERED ${entry} ${token}`)
        assertions.push([token, css, variant])
      }
      for (const [role, colors] of Object.entries(inventory.palette))
        assertions.push(['--' + role, 'color:' + colors[index]])
      result.push({ theme, density, assertions })
    }
  return result
}

async function computed(page, entry, styles, tokens) {
  const matrix = cases(entry, tokens)
  await page.setContent(
    '<main style="color:rgb(1,2,3);display:flex;flex-direction:column;align-items:start"><div>probe</div><div>probe</div></main>',
  )
  for (const content of styles) await page.addStyleTag({ content })
  const el = page.locator('div').first()
  for (const hover of [false, true]) {
    if (hover) await el.hover({ position: { x: 1, y: 1 } })
    else await page.mouse.move(600, 600)
    const failure = await el.evaluate(
      (probe, { hover, matrix }) => {
        const scope = probe.parentElement,
          reference = probe.nextElementSibling
        const actual = getComputedStyle(probe),
          expected = getComputedStyle(reference)
        for (const { theme, density, assertions } of matrix) {
          Object.assign(scope.dataset, { theme, density })
          for (const disabled of [false, true])
            for (const invalid of [false, true]) {
              const active = []
              if (hover) active.push('hover')
              if (disabled) active.push('data-disabled')
              if (invalid) active.push('aria-invalid')
              probe.toggleAttribute('data-disabled', disabled)
              probe.setAttribute('aria-invalid', String(invalid))
              for (const [token, css, variant] of assertions) {
                const variable = token.startsWith('--')
                probe.className = variable ? '' : token
                probe.style.color = variable ? 'var(' + token + ')' : ''
                reference.style.cssText = css
                // CSSOM expands shorthands, including all four border sides.
                const keys = [...reference.style]
                if (variant && !active.includes(variant))
                  reference.style.cssText = ''
                if (!keys.length || keys.some((k) => actual[k] !== expected[k]))
                  return [token, theme, density, ...active].join(' ')
              }
            }
        }
        probe.className = ''
        probe.style.color = ''
      },
      { hover, matrix },
    )
    if (failure) {
      const rule = failure.startsWith('hover:') ? 'CSS-HOVER' : 'CSS-COMPUTED'
      throw Error(`${rule} ${entry} ${failure}`)
    }
  }
}
const web = new Set([...layout].filter((t) => t.startsWith('gap-')))
const stories = new Set(web)
for (const file of sources()) {
  const result = scan(file)
  assert.deepEqual(result.diagnostics, [])
  for (const token of result.tokens) {
    stories.add(token)
    if (!file.startsWith('apps/storybook/')) web.add(token)
  }
}
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.route('https://example.test/grid.css', (r) =>
    r.fulfill({ contentType: 'text/css', body: '.grid{display:grid}' }),
  )
  for (const type of ['text/css', 'text/plain']) {
    await page.setContent(
      `<link rel="stylesheet" type="${type}" href="https://example.test/grid.css"><main class="grid"></main>`,
    )
    const display = await page
      .locator('main')
      .evaluate((el) => getComputedStyle(el).display)
    assert.equal(
      display,
      type === 'text/css' ? 'grid' : 'block',
      'CSS-COMPUTED iframe.html ' + type,
    )
  }
  const manifest = json('apps/web/dist/.vite/manifest.json')
  for (const [directory, entry, tokens, chunks] of [
    ['apps/web/dist', 'index.html', web, manifest],
    ['apps/storybook/storybook-static', 'iframe.html', stories],
  ]) {
    const path = directory + '/' + entry
    async function verify(extra = '') {
      const load = (p) =>
        read(directory + '/' + p) + (p.endsWith('.css') ? extra : '')
      const { names, styles } = await linked(entry, load, chunks)
      const all = check(path, names, tokens)
      await computed(page, entry, styles, all)
      console.log(path + ': ' + all.size + ' utilities checked')
      return styles
    }
    const styles = await verify()
    if (entry === 'iframe.html') {
      await verifyStyles(page, computed, styles, verify)
      await previewLink(page, read(path))
    }
  }

  const { head, files, root, invalidLinks, ineffective } = json(
    'tooling/fixtures/css.json',
  )
  const load = (attrs) => (path) => {
    if (!path.endsWith('.html')) return files[path]
    const link =
      attrs === undefined
        ? ''
        : `<link rel="stylesheet" href="./assets/grid.css" ${attrs}>`
    return head + link + '</head></html>'
  }
  const probe = (attrs) => linked('iframe.html', load(attrs))

  const markup = load('')('iframe.html')
  const body = '</head><body>'
  await probe('')
  for (const [tag, offset = 12] of [
    ['<base href="/open/">'],
    ['<BASE href="../">'],
    ['<base target="_parent" />'],
    ['<base target="_blank">', head.length],
    ['<style>.gap-2{gap:0!important}</style>', head.length],
    [body + '<div><STYLE>.a{color:red}</STYLE></div></body>'],
    [
      body +
        '<link rel="stylesheet" media="print" href="./assets/bad.css"></body>',
    ],
    [body + '<LINK rel="stylesheet" disabled href="./assets/bad.css"></body>'],
  ]) {
    const changed = tag.startsWith(body)
      ? markup.replace('</head>', tag)
      : markup.slice(0, offset) + tag + markup.slice(offset)
    const at = changed.search(/<(?:style|base)\b/i)
    const id = /<base/i.test(tag) ? 'CSS-BASE' : 'CSS-STYLE'
    const message =
      at < 0
        ? 'CSS-LINK iframe.html assets/bad.css'
        : `${id} iframe.html 1:${at + 1}`
    await assert.rejects(
      linked('iframe.html', (p) => (p === 'iframe.html' ? changed : files[p])),
      { message },
    )
  }
  const frame = 'iframe.html'
  const grid = (names) => check(frame, names, ['grid'])
  const missing = (names) =>
    assert.throws(() => grid(names), {
      message: 'CSS-MISSING iframe.html grid',
    })
  missing((await probe()).names)
  for (const bad of invalidLinks) {
    grid((await probe('type="text/css"')).names)
    await assert.rejects(probe(bad), {
      message: 'CSS-LINK iframe.html assets/grid.css',
    })
  }
  for (const css of ineffective) {
    grid(await selectors(files['assets/grid.css']))
    missing(await selectors(css))
    await assert.rejects(computed(page, frame, [css], ['grid']), {
      message: 'CSS-COMPUTED iframe.html grid light comfortable',
    })
  }
  const webProbe = (patch) =>
    linked('index.html', load(''), {
      ...root,
      'index.html': { ...root['index.html'], ...patch },
    })
  check('index.html', (await webProbe({})).names, ['grid'])
  await assert.rejects(webProbe({ imports: [] }), (e) =>
    e.message.startsWith('CSS-LINKS index.html'),
  )
  await assert.rejects(webProbe({ file: 'assets/other.js' }), (e) =>
    e.message.startsWith('CSS-SCRIPT index.html'),
  )
} finally {
  await browser.close()
}

const input = normalizePath(resolve(entryPoint))
let transformed = false
const result = await build({
  configFile: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'omit-token-source',
      enforce: 'pre',
      transform(code, id) {
        if (normalizePath(id) !== input) return
        assert.match(code, source)
        transformed = true
        return code.replace(source, '')
      },
    },
    tailwind(),
  ],
  build: { write: false, rolldownOptions: { input } },
})
assert.ok(transformed)
const css = result.output.filter((o) => o.fileName.endsWith('.css'))
assert.equal(css.length, 1)
const negative = await selectors(css[0].source)
assert.throws(() => check(entryPoint, negative, ['gap-8', 'bg-brand']), {
  message: 'CSS-MISSING ' + entryPoint + ' gap-8',
})
console.log('CSS-MISSING gap-8 matched after removal of token source')
