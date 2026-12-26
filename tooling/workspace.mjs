import { existsSync, globSync } from 'node:fs'
import { workspace, lock, projects, reconcile, sections } from './projects.mjs'
import assert from 'node:assert/strict'
import { json, read } from './run.mjs'
const root = json('package.json')
const exact = /^\d+\.\d+\.\d+$/
assert.equal(root.engines.node, read('.nvmrc').trim())
assert.equal(process.versions.node, root.engines.node)
assert.match(root.packageManager, /^pnpm@11\.\d+\.\d+$/)
assert.equal(
  process.env.npm_config_user_agent.split(' ')[0],
  root.packageManager.replace('@', '/'),
)
const old = [
  'src',
  'scripts',
  'index.html',
  'tsconfig.old.json',
  'vite.config.ts',
  'package-lock.json',
  'yarn.lock',
  'bun.lock',
  'npm-shrinkwrap.json',
]
function verify(files, packages) {
  for (const file of old)
    assert(!files.includes(file), 'WORKSPACE_LEGACY ' + file)
  for (const name of ['react', 'react-dom']) {
    assert.deepEqual(
      packages.filter((p) => p.startsWith(name + '@')),
      [name + '@' + workspace.catalog.react],
      'WORKSPACE_REACT ' + name,
    )
  }
}
const keys = Object.keys(lock.packages)
verify(old.filter(existsSync), keys)
assert.throws(
  () => verify(['package-lock.json'], keys),
  /WORKSPACE_LEGACY package-lock/,
)
assert.throws(
  () => verify([], keys.concat('react@18.0.0')),
  /WORKSPACE_REACT react/,
)
const withoutUi = projects.filter((p) => p !== 'packages/ui')
assert.throws(
  () => reconcile(withoutUi, lock.importers),
  /WORKSPACE_REQUIRED packages\/ui/,
)
assert.throws(
  () => reconcile(projects, {}),
  /WORKSPACE_IMPORTERS pnpm-lock.yaml/,
)
const names = new Set(projects.map((path) => json(path + '/package.json').name))
assert.equal(names.size, projects.length)
const isolated = {
  'tooling/conflicts': 'conflicts',
  'tooling/contracts': 'contracts',
}
assert.deepEqual(
  Object.keys(workspace.catalogs).sort(),
  Object.values(isolated),
)
assert.equal(
  workspace.packageExtensions['dependency-cruiser@*'].dependencies.typescript,
  workspace.catalogs.conflicts.typescript,
)
const catalogs = { default: workspace.catalog, ...workspace.catalogs }
for (const [key, catalog] of Object.entries(catalogs)) {
  for (const [name, pin] of Object.entries(catalog)) {
    assert.match(pin, exact, 'WORKSPACE_CATALOG ' + key + '/' + name)
    assert.deepEqual(
      lock.catalogs[key][name],
      { specifier: pin, version: pin },
      'WORKSPACE_LOCK ' + key + '/' + name,
    )
  }
}
function verifyPins(path, pkg) {
  for (const section of sections.all) {
    for (const [name, value] of Object.entries(pkg[section] ?? {})) {
      const catalog =
        name === 'typescript' && Object.hasOwn(isolated, path)
          ? isolated[path]
          : ''
      const internal = name.startsWith('@aster/')
      const pin = internal ? 'workspace:*' : 'catalog:' + catalog
      const known = internal
        ? names.has(name)
        : exact.test(catalogs[catalog || 'default'][name])
      assert(
        value === pin && known,
        'WORKSPACE_PIN ' + path + '/' + section + '/' + name,
      )
    }
  }
}
// Without this the bundler keeps a whole package for one small function of it.
// The apps and the tools are nobody's dependency.
function verifyEffects(path, { sideEffects }) {
  if (!/^(?:packages|domains)\//.test(path)) return
  assert(
    sideEffects === false ||
      (Array.isArray(sideEffects) &&
        sideEffects.length > 0 &&
        sideEffects.every((glob) => globSync(path + '/' + glob).length > 0)),
    'WORKSPACE_SIDE_EFFECTS ' + path,
  )
}
for (const path of projects) {
  const pkg = json(path + '/package.json')
  assert.equal(pkg.private, true)
  verifyEffects(path, pkg)
  verifyPins(path, pkg)
  for (const section of sections.installed) {
    const entries = pkg[section] ?? {}
    assert.deepEqual(
      Object.keys(entries).sort(),
      Object.keys(lock.importers[path][section] ?? {}).sort(),
      'WORKSPACE_SECTION ' + path + '/' + section,
    )
    for (const [name, value] of Object.entries(entries)) {
      const spec = lock.importers[path][section][name]
      assert.equal(spec.specifier, value, 'WORKSPACE_SPEC ' + path + '/' + name)
      const dependency = json(path + '/node_modules/' + name + '/package.json')
      assert.equal(dependency.name, name)
      if (value !== 'workspace:*') {
        const version = lock.catalogs[value.slice(8) || 'default'][name].version
        assert.equal(spec.version.split('(')[0], version)
        assert.equal(dependency.version, version)
      }
    }
  }
}
for (const sideEffects of [undefined, true, [], ['./src/gone.ts']])
  assert.throws(
    () => verifyEffects('packages/grid', { sideEffects }),
    /WORKSPACE_SIDE_EFFECTS packages\/grid/,
  )
assert.throws(
  () => verifyEffects('domains/spaces', {}),
  /WORKSPACE_SIDE_EFFECTS domains\/spaces/,
)
for (const section of sections.all) {
  verifyPins('.', { [section]: { react: 'catalog:' } })
  assert.throws(
    () => verifyPins('.', { [section]: { react: workspace.catalog.react } }),
    new RegExp('WORKSPACE_PIN ./' + section + '/react'),
  )
}
assert.throws(
  () =>
    verifyPins('tooling/conflicts', {
      devDependencies: { typescript: 'catalog:' },
    }),
  /WORKSPACE_PIN tooling\/conflicts\/devDependencies\/typescript/,
)
console.log(
  projects.length,
  'projects, one React',
  workspace.catalog.react,
  root.packageManager,
)
