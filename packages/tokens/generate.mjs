import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const { palette, rows, spacing, spacingRem } = JSON.parse(
  readFileSync(new URL('./src/tokens.json', import.meta.url), 'utf8'),
)
const roles = Object.keys(palette)
function scope(name, index) {
  return `[data-theme="${name}"] {
${roles.map((role) => `  --${role}: ${palette[role][index]};`).join('\n')}
}`
}
const css = `/* Generated from generate.mjs */
@theme inline {
${roles.map((role) => `  --color-${role}: var(--${role});`).join('\n')}
}
@theme {
  --spacing: ${spacingRem}rem;
}
:root,
${scope('light', 0)}
${scope('dark', 1)}
${Object.entries(rows)
  .map(([key, height]) => `[data-density="${key}"] { --row-h: ${height}px; }`)
  .join('\n')}
`
const source = `// Generated from generate.mjs
export const layoutClasses = ${JSON.stringify(spacing.map((n) => 'gap-' + n))} as const
export const colors = ${JSON.stringify(roles)} as const
export type Color = (typeof colors)[number]
export type Density = ${Object.keys(rows)
  .map((k) => JSON.stringify(k))
  .join(' | ')}
export type Theme = 'light' | 'dark'
export function canvasColor(read:(property:string)=>string, color: Color): string {
  const value = read('--'+color).trim()
  if (!value) throw new Error('TOKEN_SCOPE')
  return value
}
`
function check(file, expected, actual) {
  if (expected !== actual)
    throw new Error(`TOKEN_DRIFT ${file}:1 regenerate tokens`)
}
for (const [file, expected] of Object.entries({
  'index.ts': source,
  'theme.css': css,
})) {
  const path = new URL('./src/' + file, import.meta.url)
  if (process.argv.includes('--check')) {
    check(file, expected, readFileSync(path, 'utf8'))
    assert.throws(() => check(file, expected, expected + '!'), {
      message: `TOKEN_DRIFT ${file}:1 regenerate tokens`,
    })
    console.log('verified output and TOKEN_DRIFT fixture', file)
  } else writeFileSync(path, expected)
}
