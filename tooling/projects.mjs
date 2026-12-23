import { globSync } from 'node:fs'
import assert from 'node:assert/strict'
import { parse } from 'yaml'
import { read } from './run.mjs'

export const workspace = parse(read('pnpm-workspace.yaml'))
export const lock = parse(read('pnpm-lock.yaml'))
const installed = ['dependencies', 'devDependencies', 'optionalDependencies']
export const sections = { installed, all: [...installed, 'peerDependencies'] }
const roots = ['apps/*', 'domains/*', 'packages/*', 'tooling/*']
assert.deepEqual(
  workspace.packages,
  roots,
  'WORKSPACE_ROOTS pnpm-workspace.yaml',
)
export const projects = [
  '.',
  ...roots.flatMap((glob) =>
    globSync(glob + '/package.json').map((file) =>
      file.replaceAll('\\', '/').slice(0, -13),
    ),
  ),
].sort()
export function reconcile(paths, importers) {
  for (const path of [
    'apps/web',
    'apps/storybook',
    'domains/identity',
    'packages/i18n',
    'packages/platform',
    'packages/tokens',
    'packages/transport',
    'packages/ui',
    'tooling/conflicts',
    'tooling/contracts',
  ])
    assert(paths.includes(path), 'WORKSPACE_REQUIRED ' + path)
  assert.deepEqual(
    paths,
    Object.keys(importers).sort(),
    'WORKSPACE_IMPORTERS pnpm-lock.yaml',
  )
}
reconcile(projects, lock.importers)
