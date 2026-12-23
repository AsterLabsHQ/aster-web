import { declarations } from './conflicts/declarations.mjs'
import * as fs from 'node:fs'
import { resolve, posix } from 'node:path'
import assert from 'node:assert/strict'
import { pnpm, json, read } from './run.mjs'
import { sections } from './projects.mjs'
import { production, sources } from './deps/source.mjs'
const expected = [...production, 'tests', 'tsconfig.node.json'].sort()
function checkRoot(references) {
  assert.deepEqual(
    references.map((ref) => ref.path).sort(),
    expected,
    'TS_PROJECTS tsconfig.json',
  )
}
const explicit =
  'strict noUncheckedIndexedAccess exactOptionalPropertyTypes verbatimModuleSyntax composite'.split(
    ' ',
  )
const inherited =
  'strictNullChecks strictFunctionTypes strictBindCallApply strictPropertyInitialization noImplicitAny noImplicitThis alwaysStrict useUnknownInCatchVariables strictBuiltinIteratorReturn'.split(
    ' ',
  )
function check(path, options) {
  for (const flag of explicit)
    assert.equal(options[flag], true, 'TS_OPTION ' + path + '/' + flag)
  for (const flag of inherited)
    assert(options[flag] !== false, 'TS_OPTION ' + path + '/' + flag)
  assert(!options.paths && !options.noCheck, 'TS_OPTIONS ' + path)
}
const { references } = json('tsconfig.json')
checkRoot(references)
assert.throws(
  () => checkRoot(references.filter((ref) => ref.path !== 'apps/storybook')),
  /TS_PROJECTS tsconfig.json/,
)
const inputs = sources()
const auxiliary = {
  tests: [
    ...['transport', 'session', 'lifecycle', 'shell'].map(
      (name) => 'tests/unit/' + name + '.test.ts',
    ),
    ...['network', 'visual', 'shell'].map(
      (name) => 'tests/browser/' + name + '.spec.ts',
    ),
  ],
  'tsconfig.node.json': [
    'apps/web/vite.config.ts',
    'apps/storybook/.storybook/main.ts',
    'apps/storybook/vitest.config.ts',
    'playwright.config.ts',
    'vitest.config.ts',
  ],
}
const owners = new Map(
  production.map((p) => [json(p + '/package.json').name, p]),
)
const worker = 'packages/grid/tsconfig.worker.json'
const workerSource = 'packages/grid/src/worker/'
const checked = [...expected, worker]
for (const path of checked) {
  const file = path.endsWith('.json') ? path : path + '/tsconfig.json'
  const config = JSON.parse(pnpm(['exec', 'tsc', '-p', file, '--showConfig']))
  check(file, config.compilerOptions)
  if (
    path.startsWith('domains/') ||
    ['packages/tokens', 'packages/i18n'].includes(path)
  ) {
    const pure = ({ lib, types }) =>
      assert(
        lib.length === 1 && lib[0] === 'es2023' && !types.length,
        'TS_HOST ' + file,
      )
    pure(config.compilerOptions)
    assert.throws(
      () => pure({ ...config.compilerOptions, lib: ['es2023', 'dom'] }),
      { message: 'TS_HOST ' + file },
    )
  }
  for (const flag of [...explicit, ...inherited])
    assert.throws(
      () => check(file, { ...config.compilerOptions, [flag]: false }),
      (e) => e.message.split('\n')[0] === 'TS_OPTION ' + file + '/' + flag,
    )
  assert(config.files?.length, 'TS_EMPTY ' + file)
  const included = config.files.map((p) => posix.join(posix.dirname(file), p))
  if (path === worker) {
    const isolated = ({ lib, types }) =>
      assert(
        lib.length === 2 &&
          lib[0] === 'es2023' &&
          lib[1] === 'webworker' &&
          !types.length,
        'TS_HOST ' + file,
      )
    isolated(config.compilerOptions)
    assert.throws(
      () =>
        isolated({
          ...config.compilerOptions,
          lib: ['es2023', 'webworker', 'dom'],
        }),
      { message: 'TS_HOST ' + file },
    )
    assert.deepEqual(config.references ?? [], [], 'TS_REFERENCE ' + file)
    assert.deepEqual(
      included.sort((a, b) => a.localeCompare(b)),
      inputs
        .filter((f) => f.startsWith(workerSource))
        .sort((a, b) => a.localeCompare(b)),
      'TS_COVERAGE ' + file,
    )
    continue
  }
  const entries =
    auxiliary[path] ??
    inputs.filter(
      (f) => f.startsWith(path + '/') && !f.startsWith(workerSource),
    )
  if (path === 'packages/grid')
    assert(!included.some((f) => f.startsWith(workerSource)), 'TS_HOST ' + file)
  for (const entry of entries)
    assert(included.includes(entry), 'TS_COVERAGE ' + entry)
  if (auxiliary[path]) continue
  const pkg = json(path + '/package.json')
  const dependencies = sections.all
    .flatMap((section) => Object.keys(pkg[section] ?? {}))
    .filter((name) => owners.has(name))
    .map((name) => owners.get(name))
  if (path === 'packages/grid') dependencies.push(worker)
  assert.deepEqual(
    config.references
      ?.map((ref) => posix.join(path, ref.path))
      .sort((a, b) => a.localeCompare(b)) ?? [],
    [...new Set(dependencies)].sort((a, b) => a.localeCompare(b)),
    'TS_REFERENCE ' + file,
  )
}
pnpm(['exec', 'tsc', '-b', '--force'])
pnpm(['exec', 'tsc', '-b'])
for (const path of checked)
  declarations(path.endsWith('.json') ? path : path + '/tsconfig.json')
fs.mkdirSync('.work', { recursive: true })
const dir = fs.mkdtempSync('.work/graph-')
try {
  const copy = (path) => fs.copyFileSync(path, dir + '/' + path)
  copy('tsconfig.base.json')
  const upstreams = ['i18n', 'platform', 'tokens', 'ui']
  const samples = upstreams.map((name) => 'packages/' + name)
  for (const path of [...samples, 'domains/identity']) {
    fs.cpSync(path + '/src', dir + '/' + path + '/src', { recursive: true })
    for (const file of ['tsconfig.json', 'package.json'])
      copy(path + '/' + file)
  }
  const kind = process.platform === 'win32' ? 'junction' : 'dir'
  const link = (target, path) =>
    fs.symlinkSync(resolve(target), dir + '/' + path, kind)
  fs.mkdirSync(dir + '/node_modules/@aster', { recursive: true })
  for (const name of upstreams) {
    const modules = 'packages/' + name + '/node_modules'
    if (fs.existsSync(modules)) link(modules, modules)
    link(dir + '/packages/' + name, 'node_modules/@aster/' + name)
  }
  const args = ['exec', 'tsc', '-b', dir + '/domains/identity']
  pnpm(args)
  const emitted = () =>
    fs.statSync(dir + '/domains/identity/.types/src/index.d.ts').mtimeMs
  const cold = emitted()
  pnpm(args)
  assert.equal(emitted(), cold, 'TS_WARM domains/identity')
  const probe = (text) => {
    fs.writeFileSync(
      dir + '/domains/identity/src/probe.ts',
      text.replace(/\^\d{4}/g, ''),
    )
    const issues = [...text.matchAll(/\^(\d{4})/g)]
    const log = pnpm(args, { fail: issues.length ? 2 : false })
    for (const issue of issues) {
      const rows = text.slice(0, issue.index).split('\n')
      const at = rows.length + ',' + (rows.at(-1).length + 1)
      assert(
        log.includes('probe.ts(' + at + '): error TS' + issue[1] + ':'),
        log,
      )
    }
  }
  const valid = `import { ResourceOwner } from '@aster/platform'
import type { SessionAdapter } from './index'
declare const adapter: SessionAdapter
const owner = new ResourceOwner()
void adapter.verify(owner.signal)
export const f=(node:{title:string})=>node.title`
  probe(valid)
  probe(`^2584document.title
new ^2304FontFace("x","local(x)")
declare const el: HTMLElement
el.^2812ownerDocument`)
  probe(`${valid}
void adapter.verify(^2739owner)
void adapter.renew(^2345undefined)
void adapter.renew(^2739{})
void adapter.verify(^2739{aborted:true})`)
  probe('export {}')
  const upstream = dir + '/packages/platform/src/resource-owner.ts'
  const source = read(upstream)
  fs.appendFileSync(upstream, '\nexport type Leaked = AbortSignal\n')
  pnpm(args)
  const lineOf = (file, token) =>
    read(dir + '/' + file)
      .split('\n')
      .findIndex((line) => line.includes(token)) + 1
  const emittedPath = 'packages/platform/.types/src/resource-owner.d.ts'
  const at = lineOf(emittedPath, 'Leaked')
  const leak = emittedPath + '(' + at + ',22): error TS2304'
  assert.throws(
    () => declarations(dir + '/domains/identity/tsconfig.json'),
    (e) => e.message.replaceAll('\\', '/').includes(leak),
  )
  const consumer = lineOf(
    'domains/identity/src/index.ts',
    'previous.resources.dispose()',
  )
  assert(consumer > 0, 'TS_PROBE domains/identity')
  fs.writeFileSync(upstream, source.replace('dispose() {', 'release() {'))
  const result = pnpm(args, { fail: 2 }).replaceAll('\\', '/')
  assert(
    result.includes('domains/identity/src/index.ts(' + consumer + ',') &&
      result.includes("error TS2339: Property 'dispose'"),
    result,
  )
  console.log(
    checked.length,
    'strict projects, cold, warm and upstream invalidation at domains/identity/src/index.ts:' +
      consumer,
    'TS2339',
  )
} finally {
  fs.rmSync(dir, { recursive: true, force: true })
}
