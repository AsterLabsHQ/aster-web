import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build, normalizePath } from 'vite'
import { posix, relative, resolve } from 'node:path'
import { json as load } from './run.mjs'
import { areas, laterAreas } from './texts.mjs'
import { isDeepStrictEqual } from 'node:util'

const dist = 'apps/web/dist/'
const { shell, parts, unverified } = load('tooling/budgets.json')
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
const textPath = (area, file) =>
  '../../packages/i18n/src/texts/' + area + '/' + file
const grouped = Object.values(laterAreas).flat()
const firstAreas = areas.filter((area) => !grouped.includes(area))
const laterTexts = new Set([
  ...Object.values(shell.later).flatMap(({ languages }) =>
    Object.values(languages),
  ),
  ...grouped.flatMap((area) => [
    textPath(area, 'index.ts'),
    ...Object.keys(shell.languages).map((name) =>
      textPath(area, name + '.json'),
    ),
  ]),
])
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
  // A part that brings no library of its own names none.
  assert(
    files.size || Object.keys(entries).length === 0,
    'CHUNK_CONFIG exports',
  )
  return files
}
const allowed = await productionFiles(shell.entries)
const rules = {
  allowed,
  // The packages and the workers that only some parts may bring.
  heavy: [],
  workers: [],
  owners: [
    'domains/identity',
    'domains/inbox',
    'domains/search',
    'domains/spaces',
    ...['platform', 'transport', 'i18n', 'ui', 'tokens'].map(
      (name) => 'packages/' + name,
    ),
  ],
}
// A page that loads by itself may bring its own libraries.
const partRules = {}
for (const [key, part] of Object.entries(parts)) {
  const { heavy = [], workers = [] } = part
  assert(
    strings(part.owners) &&
      strings(heavy) &&
      strings(workers) &&
      heavy.every((owner) => part.owners.includes(owner)),
    'CHUNK_CONFIG ' + key,
  )
  partRules[key] = {
    allowed: allowed.union(await productionFiles(part.entries)),
    owners: [...rules.owners, ...part.owners],
    heavy: heavy.map((owner) => '../../' + owner + '/src/'),
    workers: workers.map((path) => '../../' + path),
  }
}
const fontSource = createRequire(resolve('packages/ui/package.json')).resolve(
  shell.font,
)
const fontKey = normalizePath(relative('apps/web', fontSource))
const fontBytes = readFileSync(fontSource)

const testing =
  /(?:^|[/.])(?:tests?|spec|__tests__|fixtures?|stories|storybook|tooling)(?:\/|\.|$)/i
const large =
  /(?:^|[/.])(?:grid|timeline|board|packages\/calendar|designers?|date|tree|media|workers?|echarts|@tiptap|yjs|elkjs|@xyflow|@fullcalendar|hls\.js|konva|react-aria-components)(?:\/|\.|$)/i
function checkModule(id, key, location, { allowed, owners, heavy }) {
  if (virtual.has(id)) return
  assert(
    id.includes('node_modules/')
      ? allowed.has(id) && !/\.development\.|test-utils/.test(id)
      : !testing.test(id) &&
          (heavy.some((prefix) => id.startsWith(prefix)) || !large.test(id)),
    'HEAVY_OWNER ' + location + ' ' + id,
  )
  assert(
    !id.endsWith('/frame.tsx') || key === 'src/frame.tsx',
    'STATIC_LEAK ' + location + ' ' + id,
  )
  assert(
    (/^(?:src\/|index\.html$|(?:\.\.\/\.\.\/)?node_modules\/)/.test(id) ||
      owners.some((owner) => id.startsWith('../../' + owner + '/src/'))) &&
      !/[\\?#\0]/.test(id) &&
      posix.normalize(id) === id &&
      statSync('apps/web/' + id, { throwIfNoEntry: false })?.isFile(),
    'UNRESOLVED_OWNER ' + location + ' ' + id,
  )
}

function gzipped(files) {
  return files.reduce((sum, file) => {
    const source = readFileSync(dist + file)
    assert(source.length > 0, 'EMPTY_RESOURCE ' + file)
    return sum + gzipSync(source).length
  }, 0)
}

// The build puts the frame into a group of its own, so the manifest calls its file after
// the group and not after the entry. This gives the entry its name back.
export function nameEntries(manifest, owners, keys = shell.onReady) {
  let named = manifest
  for (const key of keys) {
    if (Object.hasOwn(named, key)) continue
    const group = Object.keys(named).filter(
      (name) => name.startsWith('_') && owners[named[name].file]?.includes(key),
    )
    assert(group.length === 1, 'CHUNK_GROUP ' + key)
    const rename = (name) => (name === group[0] ? key : name)
    named = Object.fromEntries(
      Object.entries(named).map(([name, item]) => [
        rename(name),
        {
          ...item,
          ...(name === group[0] && { src: key, isDynamicEntry: true }),
          ...(item.imports && { imports: item.imports.map(rename) }),
          ...(item.dynamicImports && {
            dynamicImports: item.dynamicImports.map(rename),
          }),
        },
      ]),
    )
  }
  return named
}
const loadManifest = () =>
  nameEntries(
    load(dist + '.vite/manifest.json'),
    load(dist + '.vite/owners.json'),
  )

export function inspect(
  manifest,
  owners,
  budget = { ...shell, parts },
  graph = load(dist + '.vite/modules.json'),
) {
  assert(record(manifest) && record(owners), 'CHUNK_CONFIG .vite')
  assert(
    budget?.entry === 'index.html' &&
      strings(budget.onReady) &&
      budget.onReady.length > 0 &&
      record(budget.languages) &&
      Object.keys(budget.languages).length > 0 &&
      strings(Object.values(budget.languages)) &&
      record(budget.later) &&
      Object.keys(budget.later).length > 0 &&
      isDeepStrictEqual(
        Object.keys(budget.later).sort(),
        Object.keys(laterAreas).sort(),
      ),
    'CHUNK_CONFIG tooling/budgets.json',
  )
  for (const [group, part] of Object.entries(budget.later))
    assert(
      record(part) &&
        record(part.languages) &&
        isDeepStrictEqual(
          Object.keys(part.languages).sort(),
          Object.keys(budget.languages).sort(),
        ) &&
        strings(Object.values(part.languages)) &&
        Number.isSafeInteger(part.jsKiB) &&
        part.jsKiB >= 0,
      'CHUNK_CONFIG later.' + group,
    )
  const later = new Set([
    ...budget.onReady,
    ...Object.values(budget.languages),
    ...Object.values(budget.later).flatMap(({ languages }) =>
      Object.values(languages),
    ),
    ...Object.keys(budget.parts),
  ])
  const visited = new Set(),
    files = new Set(),
    seen = new Set(),
    dynamic = new Set()
  let current = rules
  function checkAssets(key) {
    for (const file of manifest[key].assets ?? []) {
      const name = '_worker_' + file
      const worker = manifest[name]
      if (
        worker?.isWorkerEntry === true &&
        worker.file === file &&
        current.workers.includes(worker.src)
      )
        seen.add(name)
      else
        assert(
          /^assets\/[\w.-]+\.(?:woff2?|png|webp|avif|jpe?g)$/.test(file),
          'UNREGISTERED_ASSET ' + key + ' ' + file,
        )
      files.add(file)
    }
  }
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
        Boolean(item.isDynamicEntry) === later.has(key) &&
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
      checkModule(id, key, item.file + '[' + index + ']', current),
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
    checkAssets(key)
    for (const dependency of item.imports ?? []) visit(dependency)
    for (const dependency of item.dynamicImports ?? []) dynamic.add(dependency)
  }
  visit(budget.entry)
  const initial = [...files]
  for (const key of budget.onReady) {
    assert(dynamic.has(key) && !seen.has(key), 'ASYNC_ENTRY ' + key)
    visit(key)
  }
  const shellFiles = [...files]
  // Neither the frame nor the first page can wait for the texts of a part.
  function checkFirst(file) {
    for (const id of owners[file] ?? [])
      assert(!laterTexts.has(id), 'LATER_TEXTS ' + file + ' ' + id)
  }
  shellFiles.forEach(checkFirst)
  // A person loads the files of one language. Each brings nothing else.
  function textFiles(keys, group) {
    const folders = group === undefined ? firstAreas : laterAreas[group]
    const found = {}
    for (const [name, key] of Object.entries(keys)) {
      assert(dynamic.has(key) && !seen.has(key), 'ASYNC_ENTRY ' + key)
      visit(key)
      const item = manifest[key]
      if (group === undefined) checkFirst(item.file)
      const expected = [
        key,
        ...folders.map((area) => textPath(area, name + '.json')),
      ]
      assert(
        !item.imports?.length &&
          !item.dynamicImports?.length &&
          !item.css?.length &&
          !item.assets?.length &&
          isDeepStrictEqual(new Set(owners[item.file]), new Set(expected)),
        'LANGUAGE_FILE ' + key,
      )
      found[name] = item.file
    }
    return found
  }
  const languages = textFiles(budget.languages)
  const laterFiles = {}
  for (const [group, part] of Object.entries(budget.later))
    laterFiles[group] = textFiles(part.languages, group)
  // What is there already when a part starts to load.
  const loaded = new Map([[undefined, new Set(seen)]])
  const sizes = {}
  const added = {}
  for (const [key, part] of Object.entries(budget.parts)) {
    assert(dynamic.has(key) && !seen.has(key), 'ASYNC_ENTRY ' + key)
    const before = loaded.get(part.parent)
    assert(before, 'CHUNK_CONFIG ' + key + '.parent')
    current = partRules[key]
    visit(key)
    // Parts can share a chunk. Each of them has to load it, so it counts for each.
    const own = new Set()
    function collect(name) {
      if (before.has(name) || own.has(name)) return
      own.add(name)
      const { file, imports = [] } = manifest[name]
      owners[file].forEach((id, index) =>
        checkModule(id, name, file + '[' + index + ']', current),
      )
      checkAssets(name)
      imports.forEach(collect)
    }
    collect(key)
    loaded.set(key, before.union(own))
    added[key] = [...own].flatMap((name) => [
      manifest[name].file,
      ...(manifest[name].css ?? []),
      ...(manifest[name].assets ?? []),
    ])
    assert(
      added[key].every((file) => /\.m?js$/.test(file)),
      'PART_ASSET ' + key,
    )
    sizes[key] = gzipped(added[key])
    assert(sizes[key] <= part.jsKiB * 1024, 'PART_BUDGET ' + key)
  }
  for (const key of dynamic) assert(later.has(key), 'UNKNOWN_ENTRY ' + key)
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
    // Vite builds a worker by itself.
    if (key === fontKey || item.isWorkerEntry) continue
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
  const largest = (found) =>
    Math.max(...Object.values(found).map((file) => gzipped([file])))
  const js =
    gzipped(shellFiles.filter((file) => /\.m?js$/.test(file))) +
    largest(languages)
  const css = gzipped(shellFiles.filter((file) => file.endsWith('.css')))
  assert(js > 0 && js <= budget.jsKiB * 1024, 'JS_BUDGET ' + js)
  const texts = {}
  for (const [group, files] of Object.entries(laterFiles)) {
    texts[group] = largest(files)
    assert(
      texts[group] <= budget.later[group].jsKiB * 1024,
      'TEXTS_BUDGET ' + group + ' ' + texts[group],
    )
  }
  assert(css > 0 && css <= budget.cssKiB * 1024, 'CSS_BUDGET ' + css)
  return {
    initial,
    deferred: shellFiles.filter((file) => !initial.includes(file)),
    languages,
    later: laterFiles,
    files: [...files],
    js,
    css,
    texts,
    parts: sizes,
    // What each part loads that the shell has not.
    added,
    font: fontBytes.length,
  }
}

// A worker brings only modules of its own package.
export function checkWorker({ src, file }, owners) {
  const own = src.slice(0, src.indexOf('/src/') + '/src/'.length)
  const modules = owners[file]
  assert(strings(modules) && modules.includes(src), 'OWNER_MISSING ' + file)
  for (const id of modules)
    assert(
      id.startsWith(own) && posix.normalize(id) === id && !testing.test(id),
      'WORKER_OWNER ' + file + ' ' + id,
    )
}

export function production() {
  const manifest = loadManifest()
  const result = inspect(manifest, load(dist + '.vite/owners.json'))
  const workers = Object.values(manifest).filter((item) => item.isWorkerEntry)
  const expected = new Set([
    'index.html',
    '.vite/manifest.json',
    '.vite/owners.json',
    '.vite/modules.json',
    ...result.files,
  ])
  for (const worker of workers) {
    const owners = '.vite/worker-' + worker.name + '.json'
    checkWorker(worker, load(dist + owners))
    expected.add(owners)
  }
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
  const m = loadManifest(),
    o = load(dist + '.vite/owners.json')
  assert(
    Object.values(o)
      .flat()
      .some((id) => /react[./-]compiler-runtime/.test(id)),
    'COMPILER_MISSING React Compiler runtime',
  )
  const entry = m[shell.entry]
  const complete = { ...shell, parts }
  const bad = (id, manifest = m, owners = o, budget = complete) =>
    assert.throws(
      () => inspect(manifest, owners, budget),
      (e) => e.message === id,
    )
  const withEntry = (patch) => ({ ...m, [shell.entry]: { ...entry, ...patch } })
  const withModules = (ids) => ({ ...o, [entry.file]: ids })
  bad('CHUNK_MISSING src/frame.tsx', { ...m, 'src/frame.tsx': undefined })
  // Without the group, the frame would be spread over many files.
  assert.throws(
    () => nameEntries({ [shell.entry]: entry }, o),
    (e) => e.message === 'CHUNK_GROUP src/frame.tsx',
  )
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
        () => inspect(m, withModules([...modules, id]), complete, graph),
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
  // A language stays out of the first load, and brings nothing but its texts.
  const [language] = Object.values(shell.languages)
  bad('ASYNC_ENTRY ' + language, withEntry({ imports: [language] }))
  bad('LANGUAGE_FILE ' + language, {
    ...m,
    [language]: { ...m[language], css: entry.css.map(() => 'assets/x.css') },
  })
  for (const [group, part] of Object.entries(shell.later)) {
    const change = (patch) => ({
      ...complete,
      later: { ...shell.later, [group]: { ...part, ...patch } },
    })
    bad('CHUNK_CONFIG later.' + group, m, o, change({ languages: {} }))
    const area = laterAreas[group][0]
    for (const file of [entry.file, route.file, m[language].file])
      for (const early of [
        textPath(area, 'index.ts'),
        textPath(area, 'en.json'),
      ])
        bad('LATER_TEXTS ' + file + ' ' + early, m, {
          ...o,
          [file]: [...o[file], early],
        })
    for (const key of Object.values(part.languages)) {
      const { file } = m[key]
      bad(
        'LATER_TEXTS ' + file + ' ' + o[file][0],
        withEntry({ imports: [key] }),
      )
      bad('LANGUAGE_FILE ' + key, {
        ...m,
        [key]: { ...m[key], css: ['assets/x.css'] },
      })
      bad('LANGUAGE_FILE ' + key, {
        ...m,
        [key]: { ...m[key], imports: [language] },
      })
      bad('LANGUAGE_FILE ' + key, m, {
        ...o,
        [file]: [...o[file], '../../packages/i18n/src/catalog.tsx'],
      })
    }
    const bytes = Math.max(
      ...Object.values(part.languages).map((key) => gzipped([m[key].file])),
    )
    assert.equal(result.texts[group], bytes)
    bad('TEXTS_BUDGET ' + group + ' ' + bytes, m, o, change({ jsKiB: 0 }))
  }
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
  bad('JS_BUDGET ' + result.js, m, o, { ...complete, jsKiB: 0 })
  bad('CSS_BUDGET ' + result.css, m, o, { ...complete, cssKiB: 0 })
  for (const [key, part] of Object.entries(parts))
    bad('PART_BUDGET ' + key, m, o, {
      ...complete,
      parts: { ...parts, [key]: { ...part, jsKiB: 0 } },
    })
  const worker = Object.values(m).find((item) => item.isWorkerEntry)
  const own = load(dist + '.vite/worker-' + worker.name + '.json')[worker.file]
  for (const [id, ids] of [
    ['OWNER_MISSING ' + worker.file, []],
    ...['../../packages/ui/src/cn.ts', 'node_modules/react/index.js'].map(
      (id) => ['WORKER_OWNER ' + worker.file + ' ' + id, [...own, id]],
    ),
  ])
    assert.throws(() => checkWorker(worker, { [worker.file]: ids }), {
      message: id,
    })
  // Only the part that lists the worker may bring it.
  bad('UNREGISTERED_ASSET src/schedule.tsx ' + worker.file, {
    ...m,
    'src/schedule.tsx': { ...m['src/schedule.tsx'], assets: [worker.file] },
  })
  // What one page may bring stays out of the shell and out of other pages.
  const page = 'src/record.tsx'
  const editor = '../../packages/editor/src/composer-editor.tsx'
  const other = o[m[page].file].find((id) => id.includes('domains/work-items/'))
  for (const [chunk, id] of [
    [entry.file, other],
    [m[editor].file, other],
  ])
    bad('UNRESOLVED_OWNER ' + chunk + '[' + o[chunk].length + '] ' + id, m, {
      ...o,
      [chunk]: [...o[chunk], id],
    })
  // Without its parent, the editor would bring what it shares with the page.
  assert.throws(
    () =>
      inspect(m, o, {
        ...complete,
        parts: { ...parts, [editor]: { ...parts[editor], parent: undefined } },
      }),
    (e) =>
      m[editor].imports.some((key) =>
        e.message.includes('_OWNER ' + m[key].file + '['),
      ),
  )
  bad('CHUNK_CONFIG ' + page + '.parent', m, o, {
    ...complete,
    parts: { ...parts, [page]: { ...parts[page], parent: editor } },
  })
  console.log(
    'Shell gzip bytes',
    result,
    'Unverified routes',
    Object.keys(unverified),
  )
}
