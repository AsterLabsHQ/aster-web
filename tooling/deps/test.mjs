import '../../tests/host.mjs'
import { checkPairs } from '../pairs.mjs'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { files, webEntry } from './source.mjs'
import assert from 'node:assert/strict'
import { scan, aliases } from './policy.mjs'
import { graph } from './graph.mjs'

const page = '<script type="module" src="/src/main.tsx"></script>'
await webEntry(page)
for (const bad of [
  page.replace('main', 'extra'),
  page + page,
  page + '<base href="/open/">',
  '<body></body>',
])
  await assert.rejects(webEntry(bad), {
    message: 'ARCH-ENTRY apps/web/index.html',
  })

const root = 'tooling/deps/fixtures/'
assert.deepEqual(await graph([root + 'ok.js']), [])
const unresolved = await graph([root + 'missing.js'])
assert.equal(unresolved.length, 1)
assert.equal(unresolved[0].id, 'ARCH-UNRESOLVED')
assert.equal(unresolved[0].line, 1)
assert.equal(unresolved[0].file, root + 'missing.js')
assert.deepEqual(aliases('vite.config.ts', 'export default {resolve:{}}'), [])
const alias = aliases(
  'vite.config.ts',
  "export default {resolve:{\nalias:{app:'./src'}}}",
)
assert.equal(alias[0].id, 'ARCH-ALIAS')
assert.equal(alias[0].line, 2)
const cycle = await graph([root + 'a.js', root + 'b.js'])
assert.deepEqual(
  cycle.map((item) => item.file).sort((a, b) => a.localeCompare(b)),
  [root + 'a.js', root + 'b.js'],
)
for (const item of cycle) {
  assert.equal(item.id, 'ARCH-CYCLE')
  assert.equal(item.line, 1)
  assert.equal(item.column, 1)
}

const count = checkPairs('architecture', 489, scan)
assert.deepEqual(scan('packages/transport/src/index.ts', 'fetch("/")'), [])
assert.deepEqual(
  scan(
    'apps/web/src/composition.ts',
    'import "@aster/transport";import "@aster/transport/session"',
  ),
  [],
)
mkdirSync('.work', { recursive: true })
const work = mkdtempSync('.work/policy-')
const dir = work + '/src'
try {
  mkdirSync(dir + '/coverage', { recursive: true })
  const entry = dir + '/index.ts',
    extra = dir + '/coverage/extra.ts'
  writeFileSync(entry, 'export {x} from "./coverage/extra"')
  writeFileSync(extra, 'export const x = 1')
  const inputs = files(dir, /\.ts$/)
  assert.deepEqual(inputs.sort(), [extra, entry])
  assert.deepEqual(await graph(inputs), [])
  assert.deepEqual(
    inputs.flatMap((file) => scan(file)),
    [],
  )
  const location = (item) => [item.file, item.id, item.line, item.column]
  assert.deepEqual((await graph([entry])).map(location), [
    [extra, 'ARCH-COVERAGE', 1, 1],
  ])
  writeFileSync(extra, 'fetch("/open/ping"); export const x=1')
  assert.deepEqual(inputs.flatMap((file) => scan(file)).map(location), [
    [extra, 'ARCH-NETWORK', 1, 1],
  ])
} finally {
  rmSync(work, { recursive: true, force: true })
}
console.log(
  'ARCH-CYCLE and ' + count + ' Oxc rule pairs matched exact locations',
)
