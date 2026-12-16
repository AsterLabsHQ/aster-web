import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { build, normalizePath } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { json, read } from '../../tooling/run.mjs'

const nonce = randomUUID().slice(0, 8)
const mark = (key) => '[' + nonce + ':' + key + ']'
const messages = Object.keys(json('packages/i18n/src/en.json')).map(mark)
const stories = Object.values(
  json('apps/storybook/storybook-static/index.json').entries,
).filter((entry) => entry.type === 'story')
assert(stories.length > 0)

const entry = normalizePath(resolve('apps/storybook/src/pseudo.tsx'))
const { output } = await build({
  root: 'apps/web',
  configFile: false,
  build: { write: false },
  plugins: [
    react(),
    tailwind(),
    {
      name: 'localization-test',
      enforce: 'pre',
      resolveId(id) {
        if (id === '/src/main.tsx') return entry
      },
      load(id) {
        if (id === entry) return read('tests/i18n/entry.tsx.txt')
        if (/\/packages\/i18n\/src\/(en|zh-CN)\.json$/.test(id)) {
          const keys = Object.keys(json(id))
          return JSON.stringify(
            Object.fromEntries(keys.map((k) => [k, mark(k)])),
          )
        }
      },
    },
  ],
})
const assets = new Map(
  output.map((asset) => [
    '/' + asset.fileName,
    asset.type === 'chunk' ? asset.code : asset.source,
  ]),
)

function rendered() {
  const values = []
  const text =
    /^(?:placeholder|title|label|alt|aria-(?:label|description|roledescription|placeholder|valuetext|braillelabel|brailleroledescription|colindextext|rowindextext|keyshortcuts))$/
  const refs =
    /^aria-(?:labelledby|describedby|details|errormessage|activedescendant|controls|flowto|owns)$/
  function attributes(node, location, seen = new Set()) {
    if (seen.has(node)) return
    seen.add(node)
    for (const { name, value } of node.attributes) {
      const where = location + ' ' + name
      if (text.test(name)) values.push([where, value])
      if (refs.test(name))
        for (const id of value.split(/\s+/)) {
          const target = document.getElementById(id)
          if (target) {
            values.push([where + ' #' + id, target.textContent])
            for (const child of [target, ...target.querySelectorAll('*')])
              attributes(child, where + ' #' + id, seen)
          }
        }
    }
  }
  for (const node of [document.body, ...document.body.querySelectorAll('*')]) {
    if (
      !node.checkVisibility({ visibilityProperty: true }) &&
      getComputedStyle(node).display !== 'contents'
    )
      continue
    const location = node.id ? '#' + node.id : node.localName
    for (const child of node.childNodes)
      if (child.nodeType === Node.TEXT_NODE)
        values.push([location + ' text', child.data])
    attributes(node, location)
    if (
      node.matches(
        'button,input[type=button],input[type=submit],input[type=reset]',
      )
    )
      values.push([location + ' value', node.value])
  }
  return values
}

async function violations(page) {
  const client = await page.context().newCDPSession(page)
  const { nodes } = await client.send('Accessibility.getFullAXTree')
  await client.detach()
  const values = await page.evaluate(rendered)
  const metadata = new Set(
    'role chromeRole url level invalid focusable focused editable settable readonly required multiline multiselectable orientation hasPopup autocomplete checked pressed expanded selected live relevant atomic busy hidden disabled modal'.split(
      ' ',
    ),
  )
  const fragments = new Map()
  for (const node of nodes) {
    const check = (key, field) => {
      const value = field?.value
      const location = 'AX ' + node.role.value + ' ' + key
      for (const target of field?.relatedNodes ?? [])
        if (typeof target.text === 'string')
          values.push([location + ' reference', target.text])
      if (
        metadata.has(key) ||
        typeof value !== 'string' ||
        ['idref', 'idrefList'].includes(field.type)
      )
        return
      // Reassemble soft-wrapped fragments before checking the translation marker.
      if (node.role.value === 'InlineTextBox' && key === 'name')
        fragments.set(
          node.parentId,
          (fragments.get(node.parentId) ?? '') + value,
        )
      else values.push([location, value])
    }
    for (const [name, field] of Object.entries(node)) check(name, field)
    for (const { name, value } of node.properties ?? []) check(name, value)
  }
  for (const value of fragments.values())
    values.push(['AX InlineTextBox name', value])
  assert(
    values.some(([, v]) => v.trim()),
    'No rendered messages',
  )
  return values
    .filter(([, value]) =>
      messages
        .reduce((rest, token) => rest.replaceAll(token, ''), value)
        .trim(),
    )
    .map(([where]) => 'I18N-RUNTIME ' + where)
    .sort()
}

const origin = 'http://127.0.0.1'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({
    baseURL: origin,
    serviceWorkers: 'block',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  let locale = 'en'
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/runtime-config.json')
      return route.fulfill({ json: { locale, deployment: 'private' } })
    const file = route.request().isNavigationRequest()
      ? '/index.html'
      : url.pathname
    assert(assets.has(file), file)
    const mime = { js: 'text/javascript', css: 'text/css', html: 'text/html' }
    const contentType = mime[file.split('.').at(-1)]
    assert(contentType, file)
    return route.fulfill({ body: assets.get(file), contentType })
  })
  async function visit(path) {
    await page.goto(path)
    assert.deepEqual(errors, [])
  }
  async function check(path) {
    assert.deepEqual(await violations(page), [], path)
    assert.deepEqual(errors, [])
  }
  await visit('/examples')
  await page.waitForFunction(() => typeof window.examples === 'function')
  await page.evaluate(() => window.examples(true))
  await check('translated examples')
  await page.evaluate(() => window.examples(false))
  assert.deepEqual(
    await violations(page),
    [
      '#function text',
      '#binding text',
      '#export text',
      '#mixed text',
      '#tip placeholder',
      '#tip title',
      '#submit value',
      '#name aria-label',
      '#aria aria-labelledby #hidden',
      '#help aria-description',
      '#description aria-description',
      '#details aria-braillelabel',
      '#details aria-details #hidden',
      '#error aria-errormessage #hidden',
      '#hint aria-placeholder',
      '#progress aria-valuetext',
      '#reference aria-describedby #hidden',
      '#region aria-roledescription',
      '#slider aria-valuetext',
      'AX button description',
      'AX button name',
      'AX button name',
      'AX group name',
      'AX region roledescription',
      'AX textbox labelledby reference',
      'AX textbox description',
      'AX textbox description',
      'AX textbox name',
      'AX textbox name',
      'AX textbox value',
      ...Array(7).fill('AX InlineTextBox name'),
      ...Array(7).fill('AX StaticText name'),
    ]
      .map((where) => 'I18N-RUNTIME ' + where)
      .sort(),
  )

  const routes = {
    '/': ['/', 'brand'],
    '/s/$spaceId/p/$projectId/v/$viewId': [
      '/s/demo/p/test/v/main',
      'forbidden',
    ],
    __root__: ['/missing', 'notFound'],
  }
  await visit('/inventory')
  await page.waitForFunction(() => window.inventory)
  assert.deepEqual(
    await page.evaluate(() => window.inventory),
    Object.keys(routes).sort(),
  )
  async function dialogs(path) {
    const triggers = page.getByRole('button', {
      name: mark('about'),
      exact: true,
    })
    const count = await triggers.count()
    for (let i = 0; i < count; i++) {
      await triggers.nth(i).click()
      const dialog = page.getByRole('dialog')
      await dialog.waitFor()
      await check(path + ' dialog')
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
    }
    return count
  }
  for (locale of ['en', 'zh-CN']) {
    for (const [path, key] of Object.values(routes)) {
      await visit(path)
      await page.getByText(mark(key), { exact: true }).waitFor()
      assert.equal(await page.title(), mark(key))
      await check(path)
      if (path === '/') {
        await page.getByTestId('theme').click()
        await page.getByTestId('density').click()
        await check(path + ' controls')
        assert.equal(await dialogs(path), 1)
      }
    }
  }
  await page.addInitScript((data) => {
    window.story = data.find(
      (item) => item.id === new URLSearchParams(location.search).get('id'),
    )
  }, stories)
  for (const story of stories) {
    await visit('/story?id=' + encodeURIComponent(story.id))
    await page.locator('#root > *').first().waitFor()
    await check(story.id)
    await dialogs(story.id)
  }
  const count = Object.keys(routes).length
  console.log(`Pseudo-locale: ${count} routes, ${stories.length} stories`)
} finally {
  await browser.close()
}
