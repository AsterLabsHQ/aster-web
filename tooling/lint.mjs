import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { json, pnpm } from './run.mjs'

const flags = ['exec', 'oxlint', '--config', '.oxlintrc.json', '--type-aware']
assert.deepEqual(
  JSON.parse(pnpm([...flags, '--print-config'])),
  json('tests/lint/effective.json'),
)
flags.push(
  process.env.OXLINT_THREADS
    ? '--threads=' + process.env.OXLINT_THREADS
    : '--threads=2',
  '--format=json',
)
const pairs = Object.entries(json('tests/lint/pairs.json'))
assert.equal(pairs.length, 111)
const dir = mkdtempSync('tests/lint/check-')
try {
  writeFileSync(
    dir + '/tsconfig.json',
    JSON.stringify({
      extends: '../../../tsconfig.base.json',
      compilerOptions: { types: ['node'] },
    }),
  )
  const expected = []
  // The first line is the positive twin. Mark primary and secondary diagnostics in place.
  for (const [i, [id, pair]] of pairs.entries()) {
    const split = pair.indexOf('\n')
    assert(split > 0, id)
    const ok = pair.slice(0, split)
    const suffix = i + (/^(jsx|react)/.test(id) ? '.tsx' : '.ts')
    const file = dir + '/bad' + suffix
    writeFileSync(dir + '/good' + suffix, ok)
    let removed = 0
    const bad = pair
      .slice(split + 1)
      .replace(/\^(?:\[([\w-]+\([\w-]+\))\])?/g, (mark, rule, index) => {
        expected.push([file, rule ?? id, 1, index - removed + 1])
        removed += mark.length
        return ''
      })
    assert(removed > 0, id)
    writeFileSync(file, bad)
  }
  // A file of 800 lines is fine, and one more is too many.
  const line = 'export {}\n'
  writeFileSync(dir + '/good-long.ts', line.repeat(800))
  writeFileSync(dir + '/bad-long.ts', line.repeat(801))
  expected.push([dir + '/bad-long.ts', 'eslint(max-lines)', 801, 10])
  const probe = JSON.parse(pnpm([...flags, dir], { fail: true }))
  assert.equal(probe.number_of_files, pairs.length * 2 + 2)
  const actual = probe.diagnostics.map(
    ({ filename, code, labels: [{ span }] }) => [
      filename.replaceAll('\\', '/'),
      code,
      span.line,
      span.column,
    ],
  )
  const order = (a, b) => a.join(':').localeCompare(b.join(':'))
  assert.deepEqual(actual.sort(order), expected.sort(order))
} finally {
  rmSync(dir, { recursive: true, force: true })
}
const result = JSON.parse(
  pnpm([
    ...flags,
    'apps',
    'packages',
    'domains',
    'tooling',
    'tests',
    'playwright.config.ts',
    'vitest.config.ts',
  ]),
)
assert(result.number_of_files > 0)
assert.deepEqual(result.diagnostics, [])
console.log(
  'Type-aware lint:',
  result.number_of_files,
  'files,',
  pairs.length,
  'pairs and effective config',
)
