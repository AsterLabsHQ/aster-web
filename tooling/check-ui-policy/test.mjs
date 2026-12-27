import { checkPairs } from '../pairs.mjs'
import { parse, read } from '../deps/source.mjs'
import { scope } from '../conflicts/scope.mjs'
import { verifyExports } from './classes.mjs'
import assert from 'node:assert/strict'
import { format, resolveConfig } from 'prettier'
import { conflicts } from '../conflicts/check.mjs'
import { scan, scanCss } from './policy.mjs'
import '../../tests/host.mjs'

const iconFile = 'packages/ui/src/icons.tsx'
function glyphs(text) {
  const source = parse(iconFile, text)
  const { binding } = scope(source)
  const exports = source.program.body.flatMap(
    (n) => n.declaration?.declarations ?? [],
  )
  assert.ok(exports.length)
  for (const { id, init } of exports)
    assert.deepEqual(
      binding(init.arguments[0]),
      { from: 'lucide-react', name: id.name },
      'UI-GLYPH ' + id.name,
    )
}
const original = read(iconFile)
glyphs(original)
assert.throws(
  () =>
    glyphs(
      original.replace(
        /icon\(Lucide(Inbox|Star)\)/g,
        (_, name) =>
          'icon(Lucide' + (name === 'Inbox' ? 'Star' : 'Inbox') + ')',
      ),
    ),
  /UI-GLYPH Inbox/,
)

for (const [file, good, bad] of [
  [
    'apps/web/src/example.tsx',
    'import * as R from "react";R.useId()',
    [
      'import * as R from "react";^R.createElement("span",{translate:"no"},"Save")',
      'import R from "react";const el=^R["cloneElement"];el(node)',
      'import R from "react";const alias=R;^alias.createElement("span")',
      'import R from "react";const ^{createElement:el}=R;el("span")',
      'import {createElement as el} from "react";^el("span")',
      'import {createElement} from "react";^createElement("span")',
    ],
  ],
]) {
  assert.deepEqual(scan(file, good).diagnostics, [])
  for (const input of bad)
    assert.deepEqual(
      scan(file, input.replace('^', '')).diagnostics.map((d) => [
        d.id,
        d.line,
        d.column,
      ]),
      [['UI-STYLE', 1, input.indexOf('^') + 1]],
    )
}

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
const purpose = "const form = { context: 'transition' }"
assert.deepEqual(scan(file, purpose).diagnostics, [])
const purposes = "const context = ['create', 'transition']"
assert.deepEqual(
  scan('packages/transport/src/definition.ts', purposes).diagnostics,
  [],
)
const many = 'domains/work-items/src/bulk/model.ts'
const move = "const job = { action: 'transition' }"
assert.deepEqual(scan(many, move).diagnostics, [])
for (const [path, input] of [
  [file, move],
  [many, move.replace('action', 'className')],
  [many, move.replace("'transition'", "'transition-all'")],
  ['packages/ui/src/example.tsx', purpose],
  [file, purpose.replace('context', 'className')],
  [file, purpose.replace("'transition'", "'transition-all'")],
  [file, "const context = 'transition'"],
  [file, purposes],
])
  assert.deepEqual(
    scan(path, input).diagnostics.map(({ id }) => id),
    ['UI-TRANSITION'],
  )
const internal = 'packages/ui/src/control.tsx'
checkPairs('style', 341, (file, src) =>
  file.endsWith('.css') ? scanCss(file, src) : scan(file, src).diagnostics,
)
assert.deepEqual(
  scan('packages/tokens/src/index.ts', 'const color = "#123"').diagnostics,
  [],
)
assert.deepEqual(
  scanCss(
    'packages/tokens/src/theme.css',
    ':root { --card: #fff; --aster-z-index-dialog: 20 }',
  ),
  [],
)
const escaped =
  'const p={id:"x"}; const alias=p; Object.assign(alias,{style:{opacity:0.5}}); <div {...p}/>'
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
