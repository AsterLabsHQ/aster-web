import { ESLint } from 'eslint'
import { parser } from './scope.mjs'
import plugin from 'eslint-plugin-better-tailwindcss'
import { resolve } from 'node:path'
import { accessSync } from 'node:fs'
import assert from 'node:assert/strict'

export const entryPoint = 'packages/ui/src/styles.css'
const rule = 'better-tailwindcss/no-conflicting-classes'
const eslint = new ESLint({
  overrideConfigFile: true,
  allowInlineConfig: false,
  overrideConfig: [
    {
      files: ['**/*.tsx'],
      languageOptions: { parser },
      plugins: { 'better-tailwindcss': plugin },
      settings: {
        'better-tailwindcss': {
          entryPoint: resolve(entryPoint),
          cwd: resolve('tooling/conflicts'),
        },
      },
      rules: { [rule]: 'error' },
    },
  ],
})
async function lint(text) {
  accessSync(entryPoint)
  const [result] = await eslint.lintText(text, {
    filePath: 'packages/ui/src/branches.tsx',
  })
  for (const message of result.messages)
    if (message.ruleId !== rule || message.severity !== 2)
      throw Error(JSON.stringify(message))
  return result.messages
}
async function verifyPlugin() {
  const ok = await lint('\nconst ok=<div className="flex gap-2"/>')
  assert.deepEqual(ok, [])
  const bad = await lint('\nconst bad=<div className="flex grid"/>')
  assert.ok(bad.length > 0)
  for (const msg of bad) {
    assert.equal(msg.ruleId, rule)
    assert.equal(msg.line, 2)
  }
}
// Oxc expands cn and cva before merging. One JSX attribute per reachable combination.
export async function conflicts(results) {
  await verifyPlugin()
  const branches = results.flatMap(({ combinations, report }) =>
    combinations.map(({ node, row }) => ({ node, row, report })),
  )
  if (!branches.length) throw Error('No classes for conflict checks')
  const code = branches
    .map(
      ({ row }, i) =>
        'const el' +
        i +
        '=<div className={' +
        JSON.stringify(row.join(' ')) +
        '}/>',
    )
    .join('\n')
  for (const msg of await lint(code)) {
    const { node, report } = branches[msg.line - 1]
    report(node, rule, msg.message)
  }
}
