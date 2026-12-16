import { mkdirSync, writeFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { parse } from 'yaml'
import { pnpm, json, read } from './run.mjs'
import { projects, workspace, lock } from './projects.mjs'

function policy(config) {
  assert.deepEqual(
    config.allowBuilds,
    { esbuild: true, msw: false },
    'SUPPLY_BUILD pnpm-workspace.yaml',
  )
  assert(
    Number.isInteger(config.minimumReleaseAge) &&
      config.minimumReleaseAge >= 1440 &&
      !('minimumReleaseAgeExclude' in config),
    'SUPPLY_AGE pnpm-workspace.yaml',
  )
}
function audit({ metadata }) {
  assert(
    Number.isInteger(metadata.totalDependencies) &&
      metadata.totalDependencies > 0,
    'SUPPLY_EMPTY audit',
  )
  for (const severity of ['high', 'critical'])
    assert.equal(
      metadata.vulnerabilities[severity],
      0,
      'SUPPLY_AUDIT ' + severity,
    )
}
function safe(value) {
  assert(
    !JSON.stringify(value).includes(JSON.stringify(resolve('.')).slice(1, -1)),
    'SUPPLY_PRIVATE inventory',
  )
  assert(
    !/(?:\b[a-z]:[\\/]|\\\\|\/(?:Users|home|tmp|var|root)\/|[\w.+-]+@[\w-]+\.[a-z]{2,}\b)/i.test(
      JSON.stringify(value),
    ),
    'SUPPLY_PRIVATE inventory',
  )
}
function verify(expected, licenses, bom) {
  assert(expected.size > 0, 'SUPPLY_EMPTY graph')
  assert.equal(bom.bomFormat, 'CycloneDX')
  const actual = new Map()
  for (const { name, version, license } of licenses) {
    const key = name + '@' + version
    assert(
      typeof license === 'string' &&
        license.trim() !== '' &&
        !/unknown|unlicensed|noassertion/i.test(license),
      'SUPPLY_UNKNOWN ' + key,
    )
    assert(!actual.has(key), 'SUPPLY_DUPLICATE ' + key)
    actual.set(key, license)
  }
  const components = bom.components.map(keyOf)
  for (const key of expected) {
    assert(actual.has(key), 'SUPPLY_LICENSE ' + key)
    assert(components.includes(key), 'SUPPLY_SBOM ' + key)
  }
  assert.equal(actual.size, expected.size, 'SUPPLY_EXTRA licenses')
  assert.equal(components.length, expected.size, 'SUPPLY_EXTRA components')
  safe([licenses, bom])
}
function keyOf({ group, name, version }) {
  return (group ? group + '/' : '') + name + '@' + version
}
const ok = { name: 'react', version: '1.0.0', license: 'MIT' },
  sample = new Set(['react@1.0.0'])
const valid = { bomFormat: 'CycloneDX', components: [ok] }
verify(sample, [ok], valid)
assert.throws(() => verify(sample, [], valid), /SUPPLY_LICENSE react@1.0.0/)
assert.throws(
  () => verify(sample, [ok], { ...valid, components: [] }),
  /SUPPLY_SBOM react@1.0.0/,
)
assert.throws(
  () => verify(sample, [{ ...ok, license: 'unknown' }], valid),
  /SUPPLY_UNKNOWN react@1.0.0/,
)
assert.throws(() => verify(new Set(), [], valid), /SUPPLY_EMPTY graph/)
for (const item of [
  ['example', 'example.invalid'].join('@'),
  resolve('package.json'),
])
  assert.throws(() => safe(item), /SUPPLY_PRIVATE inventory/)
policy(workspace)
assert.throws(
  () => policy({ ...workspace, allowBuilds: { other: true } }),
  /SUPPLY_BUILD pnpm-workspace.yaml/,
)
for (const change of [
  { minimumReleaseAge: 1 },
  { minimumReleaseAgeExclude: ['*'] },
])
  assert.throws(
    () => policy({ ...workspace, ...change }),
    /SUPPLY_AGE pnpm-workspace.yaml/,
  )
const stats = {
  totalDependencies: 1,
  vulnerabilities: { high: 0, critical: 0 },
}
audit({ metadata: stats })
for (const severity of ['high', 'critical'])
  assert.throws(
    () =>
      audit({
        metadata: {
          ...stats,
          vulnerabilities: { ...stats.vulnerabilities, [severity]: 1 },
        },
      }),
    new RegExp('SUPPLY_AUDIT ' + severity),
  )

const tree = JSON.parse(pnpm(['-r', 'list', '--depth', 'Infinity', '--json']))
assert.deepEqual(
  tree.map((p) => relative('.', p.path).replaceAll('\\', '/') || '.').sort(),
  projects,
  'SUPPLY_WORKSPACES pnpm list',
)
const skipped = new Set(
  parse(read('node_modules/.modules.yaml')).skipped.map(
    (id) => id.split('(')[0],
  ),
)
const graph = new Map()
function visit(pkg) {
  for (const section of [
    'dependencies',
    'optionalDependencies',
    'devDependencies',
  ]) {
    for (const dep of Object.values(pkg[section] ?? {})) {
      if (!dep.version.startsWith('link:')) {
        const key = dep.from + '@' + dep.version
        assert(Object.hasOwn(lock.packages, key), 'SUPPLY_LOCK ' + key)
        if (!skipped.has(key)) {
          const { name, version, license } = json(dep.path + '/package.json')
          assert.equal(name + '@' + version, key, 'SUPPLY_PACKAGE ' + key)
          if (graph.has(key))
            assert.equal(
              graph.get(key).license,
              license,
              'SUPPLY_CONFLICT ' + key,
            )
          graph.set(key, { name, version, license })
        }
      }
      visit(dep)
    }
  }
}
for (const pkg of tree) visit(pkg)
const licenses = [...graph.values()].sort((a, b) =>
  keyOf(a).localeCompare(keyOf(b)),
)
const bom = JSON.parse(
  pnpm(['sbom', '--sbom-format', 'cyclonedx', '--lockfile-only']),
)
const locked = Object.keys(lock.packages)
assert.deepEqual(
  bom.components.map(keyOf).sort(),
  locked.sort(),
  'SUPPLY_LOCK sbom',
)
for (const id of skipped)
  assert(
    lock.packages[id]?.os ||
      Object.entries(lock.snapshots).some(
        ([key, v]) => key.split('(')[0] === id && v.optional === true,
      ),
    'SUPPLY_SKIPPED ' + id,
  )
const expected = new Set(locked.filter((id) => !skipped.has(id)))
bom.components = bom.components.filter(
  (component) => !skipped.has(keyOf(component)),
)
const refs = new Set([
  bom.metadata.component['bom-ref'],
  ...bom.components.map((component) => component['bom-ref']),
])
bom.dependencies = bom.dependencies
  .filter((edge) => refs.has(edge.ref))
  .map((edge) => ({
    ...edge,
    dependsOn: edge.dependsOn.filter((ref) => refs.has(ref)),
  }))
verify(expected, licenses, bom)
const result = JSON.parse(pnpm(['audit', '--audit-level', 'high', '--json']))
audit(result)
mkdirSync('artifacts', { recursive: true })
for (const [file, value] of [
  ['licenses', licenses],
  ['sbom', bom],
])
  writeFileSync('artifacts/' + file + '.json', JSON.stringify(value, null, 2))
console.log(
  tree.length,
  'projects,',
  locked.length,
  'locked,',
  skipped.size,
  'platform exclusions,',
  licenses.length,
  'licenses and SBOM components',
  result.metadata.vulnerabilities,
)
