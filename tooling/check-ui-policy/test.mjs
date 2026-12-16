import { checkPairs } from '../pairs.mjs'
import { verifyExports } from './classes.mjs'
import assert from 'node:assert/strict'
import { format, resolveConfig } from 'prettier'
import { conflicts } from '../conflicts/check.mjs'
import { scan } from './policy.mjs'
import '../../tests/host.mjs'

const barrel =
  'export {cn} from "./cn"; export {Stack, Inline, Grid, Box} from "./layout"'
verifyExports(barrel)
assert.throws(() => verifyExports(barrel.replace('Stack', 'Button as Stack')), {
  message: 'UI-EXPORT packages/ui/src/index.ts Stack',
})
assert.throws(() => verifyExports(barrel.replace('./cn', './custom')), {
  message: 'UI-EXPORT packages/ui/src/index.ts cn',
})
const file = 'domains/alpha/src/route.tsx'
const internal = 'packages/ui/src/control.tsx'
checkPairs('style', 52, (file, src) => scan(file, src).diagnostics)
const escaped =
  'const p={id:"x"}; const alias=p; Object.assign(alias,{style:{color:"red"}}); <div {...p}/>'
assert.deepEqual(
  scan(file, escaped).diagnostics.map(({ detail: _detail, ...x }) => x),
  [
    { file, id: 'UI-STYLE', line: 1, column: 34 },
    { file, id: 'UI-SPREAD', line: 1, column: 83 },
  ],
)
const cva = 'import {cva} from "class-variance-authority"\nconst b=cva'
const variants = '("",{variants:{kind:{a:"flex",b:"grid"}}})'
const result = scan(internal, cva + variants)
assert.deepEqual(result.diagnostics, [])

const options = await resolveConfig('packages/ui/src/controls.tsx')
const sorted = await format(
  cva + '("gap-4 flex", {variants:{kind:{a:"gap-2 grid"}}})',
  { ...options, parser: 'typescript' },
)
assert.ok(
  sorted.includes('flex gap-4') && sorted.includes('grid gap-2'),
  sorted,
)

await conflicts([result])
assert.deepEqual(result.diagnostics, [])
const css = scan(internal, '\n<div className="rounded-md rounded-lg"/>')
await conflicts([css])
assert.equal(
  css.diagnostics[0]?.id,
  'better-tailwindcss/no-conflicting-classes',
)
assert.equal(css.diagnostics[0].line, 2)
console.log(
  'UI: receiver, token, variant, geometry, sorting and conflict fixtures passed',
)
