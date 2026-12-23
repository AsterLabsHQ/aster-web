import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build, normalizePath } from 'vite'
import { posix, relative, resolve } from 'node:path'
import { json as load } from './run.mjs'
import { isDeepStrictEqual } from 'node:util'

const dist = 'apps/web/dist/'
const { shell, unverified } = load('tooling/budgets.json')
const record = (value) =>
  !!value && Object.getPrototypeOf(value) === Object.prototype
const strings = (value) =>
  Array.isArray(value) &&
  value.every((s) => typeof s === 'string' && s.trim() === s && s !== '') &&
  new Set(value).size === value.length
const fields = new Set(
  'file name src isEntry isDynamicEntry imports dynamicImports assets css'.split(
    ' ',
  ),
)
const virtual = new Set([
  '\0rolldown/runtime.js',
  '\0vite/modulepreload-polyfill.js',
  '\0vite/preload-helper.js',
])
// Resolve a second production graph from reviewed exports, independent of application imports.
async function productionFiles(entries) {
  const files = new Set()
  for (const [owner, specs] of Object.entries(entries)) {
    assert(strings(specs) && specs.length, 'CHUNK_CONFIG ' + owner)
    const entry = normalizePath(resolve(owner, 'entry.mjs'))
    const code = specs
      .map((spec, i) => `export * as api${i} from ${JSON.stringify(spec)}`)
      .join('\n')
    const resolver = {
      name: 'shell-exports',
      resolveId: (id) => (normalizePath(id) === entry ? entry : null),
      load: (id) => (id === entry ? code : null),
    }
    const { output } = await build({
      configFile: false,
      root: owner,
      mode: 'production',
      logLevel: 'error',
      plugins: [resolver],
      build: {
        write: false,
        minify: false,
        rolldownOptions: { input: entry, preserveEntrySignatures: 'strict' },
      },
    })
    for (const chunk of output)
      if (chunk.type === 'chunk')
        for (const id of chunk.moduleIds)
          if (id.includes('node_modules/'))
            files.add(normalizePath(relative('apps/web', id)))
  }
  assert(files.size, 'CHUNK_CONFIG exports')
  return files
}
const allowed = await productionFiles(shell.entries)
const fontSource = createRequire(resolve('packages/ui/package.json')).resolve(
  shell.font,
)
const fontKey = normalizePath(relative('apps/web', fontSource))
const fontBytes = readFileSync(fontSource)

function checkModule(id, key, location) {
  if (virtual.has(id)) return
  assert(
    id.includes('node_modules/')
      ? allowed.has(id) && !/\.development\.|test-utils/.test(id)
      : !/(?:^|[/.])(?:tests?|spec|__tests__|fixtures?|stories|storybook|tooling|grid|timeline|board|designers?|date|tree|media|workers?|echarts|@tiptap|yjs|elkjs|@xyflow|@fullcalendar|hls\.js|konva|react-aria-components)(?:\/|\.|$)/i.test(
          id,
        ),
    'HEAVY_OWNER ' + location + ' ' + id,
  )
  assert(
    !id.endsWith('/frame.tsx') || key === 'src/frame.tsx',
    'STATIC_LEAK ' + location + ' ' + id,
  )
  assert(
    /^(?:src\/|index\.html$|(?:\.\.\/\.\.\/)?node_modules\/|\.\.\/\.\.\/(?:domains\/(?:identity|spaces)|packages\/(?:platform|transport|i18n|ui|tokens))\/src\/)/.test(
      id,
    ) &&
      !/[\\?#\0]/.test(id) &&
      posix.normalize(id) === id &&
      statSync('apps/web/' + id, { throwIfNoEntry: false })?.isFile(),
    'UNRESOLVED_OWNER ' + location + ' ' + id,
  )
}

export function inspect(
  manifest,
  owners,
  budget = shell,
  graph = load(dist + '.vite/modules.json'),
) {
  assert(record(manifest) && record(owners), 'CHUNK_CONFIG .vite')
  assert(
    budget?.entry === 'index.html' &&
      strings(budget.onReady) &&
      budget.onReady.length > 0,
    'CHUNK_CONFIG tooling/budgets.json',
  )
  const visited = new Set(),
    files = new Set(),
    seen = new Set(),
    dynamic = new Set()
  function visit(key) {
    if (seen.has(key)) return
    seen.add(key)
    const item = manifest[key]
    assert(Object.hasOwn(manifest, key) && record(item), 'CHUNK_MISSING ' + key)
    assert(
      Object.keys(item).every((field) => fields.has(field)) &&
        ['name', 'src'].every(
          (field) =>
            !Object.hasOwn(item, field) ||
            (typeof item[field] === 'string' && item[field]),
        ) &&
        ['isEntry', 'isDynamicEntry'].every(
          (field) =>
            !Object.hasOwn(item, field) || typeof item[field] === 'boolean',
        ) &&
        Boolean(item.isEntry) === (key === budget.entry) &&
        Boolean(item.isDynamicEntry) === budget.onReady.includes(key) &&
        ((!item.isEntry && !item.isDynamicEntry) || item.src === key),
      'CHUNK_ENTRY ' + key,
    )
    for (const field of ['imports', 'dynamicImports', 'css', 'assets']) {
      if (Object.hasOwn(item, field))
        assert(strings(item[field]), 'CHUNK_LIST ' + key + '.' + field)
    }
    assert(
      typeof item.file === 'string' &&
        /^assets\/[\w.-]+\.m?js$/.test(item.file) &&
        !visited.has(item.file),
      'CHUNK_FILE ' + key,
    )
    const modules = owners[item.file]
    assert(strings(modules) && modules.length, 'OWNER_MISSING ' + item.file)
    modules.forEach((id, index) =>
      checkModule(id, key, item.file + '[' + index + ']'),
    )
    if (item.src) assert(modules.includes(item.src), 'OWNER_ENTRY ' + key)
    visited.add(item.file)
    files.add(item.file)
    for (const file of item.css ?? []) {
      assert(
        /^assets\/[\w.-]+\.css$/.test(file),
        'CHUNK_CSS ' + key + ' ' + file,
      )
      files.add(file)
    }
    for (const file of item.assets ?? []) {
      assert(
        /^assets\/[\w.-]+\.(?:woff2?|png|webp|avif|jpe?g)$/.test(file),
        'UNREGISTERED_ASSET ' + key + ' ' + file,
      )
      files.add(file)
    }
    for (const dependency of item.imports ?? []) visit(dependency)
    for (const dependency of item.dynamicImports ?? []) dynamic.add(dependency)
  }
  visit(budget.entry)
  const initial = [...files]
  for (const key of budget.onReady) {
    assert(dynamic.has(key) && !seen.has(key), 'ASYNC_ENTRY ' + key)
    visit(key)
  }
  for (const key of dynamic)
    assert(budget.onReady.includes(key), 'UNKNOWN_ENTRY ' + key)
  const font = manifest[fontKey]
  assert(
    font &&
      font.src === fontKey &&
      /^assets\/inter-latin-wght-normal-[\w-]+\.woff2$/.test(font.file) &&
      initial.includes(font.file) &&
      readFileSync(dist + font.file).equals(fontBytes) &&
      [...files].filter((file) => /\.woff2?$/.test(file)).length === 1,
    'CHUNK_FONT use only the pinned Latin Inter file in the initial shell',
  )
  seen.add(fontKey)
  for (const key of Object.keys(manifest))
    assert(seen.has(key), 'UNKNOWN_MANIFEST ' + key)
  for (const key of Object.keys(owners))
    assert(visited.has(key), 'UNKNOWN_CHUNK ' + key)

  assert(
    record(graph) && Object.keys(graph).length === visited.size,
    'CHUNK_GRAPH .vite/modules.json',
  )
  for (const [key, item] of Object.entries(manifest)) {
    if (key === fontKey) continue
    const file = item.file,
      chunk = graph[file]
    assert(strings(chunk?.modules), 'CHUNK_GRAPH ' + file)
    const expected = new Set(chunk.modules)
    if (item.isEntry)
      assert(
        expected.has('src/main.tsx'),
        'CHUNK_GRAPH ' + file + ' src/main.tsx',
      )
    const reported = new Set(owners[file])
    for (const id of expected)
      assert(reported.has(id), 'OWNER_OMITTED ' + file + ' ' + id)
    for (const id of reported)
      assert(expected.has(id), 'OWNER_EXTRA ' + file + ' ' + id)
    for (const field of ['imports', 'dynamicImports']) {
      const outputs = (item[field] ?? []).map((key) => manifest[key].file)
      assert(
        strings(chunk[field]) &&
          isDeepStrictEqual(outputs.sort(), chunk[field].sort()),
        'CHUNK_GRAPH ' + file + '.' + field,
      )
    }
  }
  let js = 0,
    css = 0
  for (const file of files) {
    const source = readFileSync(dist + file)
    assert(source.length > 0, 'EMPTY_RESOURCE ' + file)
    const bytes = gzipSync(source).length
    if (file.endsWith('.css')) css += bytes
    else if (/\.m?js$/.test(file)) js += bytes
  }
  assert(js > 0 && js <= budget.jsKiB * 1024, 'JS_BUDGET ' + js)
  assert(css > 0 && css <= budget.cssKiB * 1024, 'CSS_BUDGET ' + css)
  return {
    initial,
    deferred: [...files].filter((file) => !initial.includes(file)),
    files: [...files],
    js,
    css,
    font: fontBytes.length,
  }
}

export function production() {
  const result = inspect(
    load(dist + '.vite/manifest.json'),
    load(dist + '.vite/owners.json'),
  )
  const expected = new Set([
    'index.html',
    '.vite/manifest.json',
    '.vite/owners.json',
    '.vite/modules.json',
    ...result.files,
  ])
  for (const path of readdirSync(dist, { recursive: true })) {
    if (statSync(dist + path).isFile())
      assert(
        expected.delete(path.replaceAll('\\', '/')),
        'UNKNOWN_OUTPUT ' + path,
      )
  }
  assert(expected.size === 0, 'MISSING_OUTPUT ' + [...expected].join(','))
  return result
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = production()
  const m = load(dist + '.vite/manifest.json'),
    o = load(dist + '.vite/owners.json')
  assert(
    Object.values(o)
      .flat()
      .some((id) => /react[./-]compiler-runtime/.test(id)),
    'COMPILER_MISSING React Compiler runtime',
  )
  const entry = m[shell.entry]
  const bad = (id, manifest = m, owners = o, budget = shell) =>
    assert.throws(
      () => inspect(manifest, owners, budget),
      (e) => e.message === id,
    )
  const withEntry = (patch) => ({ ...m, [shell.entry]: { ...entry, ...patch } })
  const withModules = (ids) => ({ ...o, [entry.file]: ids })
  bad('CHUNK_MISSING src/frame.tsx', { ...m, 'src/frame.tsx': undefined })
  bad('CHUNK_LIST index.html.css', withEntry({ css: entry.css[0] }))
  bad('CHUNK_ENTRY index.html', withEntry({ isEntry: false }))
  bad('UNKNOWN_MANIFEST ignored', { ...m, ignored: entry })
  const modules = o[entry.file]
  for (const invalid of [[], 'node_modules/echarts/index.js', [null], ['']]) {
    assert.deepEqual(inspect(m, withModules([...modules])), result)
    bad('OWNER_MISSING ' + entry.file, m, withModules(invalid))
  }
  const location = entry.file + '[' + modules.length + '] '
  for (const ids of [
    ['index.html'],
    ...['src/main.tsx', 'src/router.tsx', 'src/policy.ts'].map((id) =>
      modules.filter((name) => name !== id),
    ),
  ]) {
    assert.deepEqual(inspect(m, withModules([...modules])), result)
    const first = load(dist + '.vite/modules.json')[entry.file].modules.find(
      (id) => !ids.includes(id),
    )
    bad('OWNER_OMITTED ' + entry.file + ' ' + first, m, withModules(ids))
  }
  const extra = [...allowed].find((id) => !modules.includes(id))
  assert(extra)
  const client = modules.find((id) =>
    id.endsWith('/node_modules/react-dom/client.js'),
  )
  assert(client)
  for (const prefix of [
    'node_modules/react-dom/',
    client.slice(0, -'client.js'.length),
  ])
    for (const subpath of [
      'test-utils.js',
      'cjs/react-dom-test-utils.production.js',
      'cjs/react-dom-client.development.js',
      'server.node.js',
      'static.browser.js',
      'cjs/react-dom-server.browser.production.js',
      'server.edge.js',
      'profiling.js',
      'client.react-server.js',
    ]) {
      const id = prefix + subpath
      assert(statSync('apps/web/' + id).isFile())
      const graph = load(dist + '.vite/modules.json')
      graph[entry.file].modules.push(id)
      assert.deepEqual(inspect(m, o), result)
      assert.throws(
        () => inspect(m, withModules([...modules, id]), shell, graph),
        { message: 'HEAVY_OWNER ' + location + id },
      )
    }
  bad(
    'OWNER_EXTRA ' + entry.file + ' ' + extra,
    m,
    withModules([...modules, extra]),
  )
  bad(
    'HEAVY_OWNER ' + location + 'node_modules/react/package.json',
    m,
    withModules([...modules, 'node_modules/react/package.json']),
  )
  const route = m['src/frame.tsx']
  bad('CHUNK_GRAPH ' + route.file + '.imports', {
    ...m,
    'src/frame.tsx': { ...route, imports: [] },
  })
  for (const [rule, ids] of Object.entries(
    load('tooling/fixtures/owners.json'),
  )) {
    assert(ids.length, 'OWNER_FIXTURES ' + rule)
    for (const id of ids) {
      assert.deepEqual(inspect(m, withModules(modules.toReversed())), result)
      bad(rule + ' ' + location + id, m, withModules([...modules, id]))
    }
  }
  bad('ASYNC_ENTRY src/frame.tsx', withEntry({ imports: ['src/frame.tsx'] }))
  for (const file of [
    'assets/worker.js',
    'assets/opaque.wasm',
    'assets/alien.mjs',
  ])
    bad('UNREGISTERED_ASSET index.html ' + file, withEntry({ assets: [file] }))
  bad('CHUNK_FONT use only the pinned Latin Inter file in the initial shell', {
    ...m,
    [fontKey]: undefined,
  })
  bad(
    'CHUNK_FONT use only the pinned Latin Inter file in the initial shell',
    withEntry({ assets: [...entry.assets, 'assets/other.woff2'] }),
  )
  bad('UNKNOWN_CHUNK worker.js', m, { ...o, 'worker.js': ['layout.ts'] })
  bad(
    'UNKNOWN_ENTRY designer.ts',
    withEntry({ dynamicImports: [...entry.dynamicImports, 'designer.ts'] }),
  )
  bad('JS_BUDGET ' + result.js, m, o, { ...shell, jsKiB: 0 })
  bad('CSS_BUDGET ' + result.css, m, o, { ...shell, cssKiB: 0 })
  console.log(
    'Shell gzip bytes',
    result,
    'Unverified routes',
    Object.keys(unverified),
  )
}
