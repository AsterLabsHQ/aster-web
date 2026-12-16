import { moduleSource } from './standalone.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join } from 'node:path'
import ts from 'typescript'
import { parse, stringify } from 'yaml'
import * as artifact from './artifact.mjs'
import { pointer } from './schema.mjs'
import { sha256, canonical } from './bundle.mjs'
import { generate, temporary } from './sdk.mjs'

const fixture = (name) => readFileSync(join('tests/contracts', name))
const pretty = (value) => Buffer.from(JSON.stringify(value, null, 2) + '\n')
const server = { browser: false }
const digest = (bytes) => 'sha256:' + sha256(bytes)
function load(change, mutate) {
  const input = JSON.parse(fixture('metadata.json'))
  input.spec = parse(fixture('openapi.yaml').toString())
  change?.(input)
  const { source, policy, permissions, events, diff, oci, lock } = input
  const files = {
    'openapi.yaml': Buffer.from(input.yaml ?? stringify(input.spec)),
    'permissions.json': canonical(permissions),
    'events.json': input.eventBytes ?? canonical(events),
    'diff.json': canonical(diff),
  }
  const hashes = {}
  for (const name of Object.keys(files)) hashes[name] = sha256(files[name])
  files['manifest.json'] = canonical({ files: hashes, ...source })
  for (const layer of oci.layers) {
    const bytes = files[layer.annotations['org.opencontainers.image.title']]
    if (bytes)
      Object.assign(layer, { digest: digest(bytes), size: bytes.length })
  }
  files['oci-manifest.json'] = canonical(oci)
  lock.digest = digest(files['oci-manifest.json'])
  files['lock.json'] = canonical(lock)
  files['operations.json'] = canonical(policy)
  mutate?.(files)
  return artifact.validateArtifact((name) => files[name])
}

function compileClient(directory) {
  const entry = join(directory, 'client.ts')
  writeFileSync(entry, fixture('client.ts.txt'))
  const program = ts.createProgram([entry, join(directory, 'operations.ts')], {
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    noEmitOnError: true,
    types: [],
  })
  const messages = ts.getPreEmitDiagnostics(program).map((d) => d.messageText)
  assert.deepEqual(messages, [])
  function write(name, content) {
    if (['client.js', 'operations.js'].includes(basename(name)))
      writeFileSync(join(directory, basename(name)), content)
  }
  assert.equal(program.emit(undefined, write).emitSkipped, false)
  const dispatch = join(directory, 'dispatch.mjs')
  const require = createRequire(import.meta.url)
  const local = createRequire(dispatch)
  assert.equal(local.resolve('openapi-fetch'), require.resolve('openapi-fetch'))
  writeFileSync(dispatch, fixture('dispatch.mjs.txt'))
  execFileSync(process.execPath, ['--experimental-strip-types', dispatch], {
    stdio: 'inherit',
  })
}

async function rejects(id, location, action) {
  const rule = id === id.toLowerCase() ? id + ' ' : ''
  const code = rule ? 'OPENAPI' : id
  const expected = 'CONTRACT-' + code + ' ' + location + ' — ' + rule
  const match = (e) => e.message.startsWith(expected)
  await assert.rejects(async () => action(), match, 'Expected ' + expected)
  console.log('Rejected', expected)
}

function documents() {
  const schemas = parse(fixture('document.yaml').toString())
  const fields = schemas.Envelope.properties
  const record = fields.opt.properties.data
  const map = { type: 'object', additionalProperties: record }
  const branch = (kind, data) => ({
    properties: { kind: { const: kind }, data },
    required: ['data', 'kind'],
  })
  const union = (a, b) => ({ oneOf: [branch('doc', a), branch('map', b)] })
  fields.tag = union(record, record)
  fields.closedTag = union(fields.noKeys, fields.noKeys)
  fields.mapOf = union(map, map)
  return JSON.parse(JSON.stringify(schemas))
}
export function sample() {
  return load(({ spec, policy: { operations }, events }) => {
    const { schemas } = spec.components
    const error = schemas.Error
    error.allOf = [{ ...structuredClone(error), additionalProperties: false }]
    Object.assign(schemas, documents())
    const post = structuredClone(spec.paths['/open/ping'].get)
    post.operationId = 'document'
    const content = post.responses[200].content
    const ref = { $ref: '#/components/schemas/Envelope' }
    content['application/json'].schema = ref
    post.requestBody = { required: true, content: structuredClone(content) }
    spec.paths['/open/document'] = { post }
    operations.document = { ...operations.ping, csrf: true, idempotency: true }
    const data = JSON.stringify({ $defs: schemas, ...ref })
    const json = data.replaceAll('#/components/schemas/', '#/$defs/')
    const event = JSON.parse(json)
    const fields = event.$defs.Envelope.properties
    delete fields.pet.discriminator
    Object.assign(event.$defs, { allowed: true, forbidden: false })
    fields.allowed = { $ref: '#/$defs/allowed' }
    fields.forbidden = { $ref: '#/$defs/forbidden' }
    events.events[0].dataSchema = event
  })
}

export async function fixtures() {
  const numericKeys = { nested: [{ 2: '"', 10: '\n' }] }
  const expected = fixture('canonical.json')
  assert.deepEqual(canonical(numericKeys), expected)
  assert.notDeepEqual(pretty(numericKeys), expected)
  const numeric = (invalid) =>
    load((input) => {
      input.events.events[0].dataSchema.examples = [numericKeys]
      if (invalid) input.eventBytes = pretty(input.events)
    })
  await numeric(false)
  await rejects('CANONICAL', 'events.json', () => numeric(true))
  const valid = await sample()
  artifact.checkAcknowledgements(artifact.compareBase(valid, valid), [])
  assert.equal(valid.browser.ping.path, '/open/ping')
  const serverOnly = (names) =>
    load(({ policy, events }) => {
      policy.operations.ping = server
      policy.events = names
      events.events.unshift({ ...events.events[0], name: 'internal' })
    })
  const restricted = await serverOnly(['ping'])
  assert.equal(restricted.browserEvents[0].name, 'ping')
  assert.deepEqual(Object.keys(restricted.browser), [])
  const response = valid.api.paths['/open/ping'].get.responses['200']
  assert.equal(response.description, 'Alive, ready')
  assert.equal(response.content['application/json'].schema.default, null)
  await checkBundle(await load())
  await checkReferences()

  await temporary(async (directory) => {
    const left = join(directory, 'left')
    const right = join(directory, 'right')
    const empty = await serverOnly([])
    await generate(empty, right)
    await generate(empty, right, 'drift')
    await rejects('SDK-FILES', 'generated/', () =>
      generate(empty, directory, 'drift'),
    )
    await generate(restricted, right)
    assert.deepEqual(readdirSync(right), ['event0.mjs'])
    await generate(valid, left)
    const drift = () => generate(valid, left, 'drift')
    await drift()
    const schema = join(left, 'schema.d.ts')
    assert(readFileSync(schema).includes('Shared:'))
    writeFileSync(schema, '')
    await rejects('SDK-BYTES', 'schema.d.ts', drift)
    await generate(valid, left)
    const fields = valid.api.components.schemas.Envelope.properties
    const union = structuredClone(fields.choice)
    Object.assign(union.properties, { a: true, b: true })
    union.unevaluatedProperties = false
    writeFileSync(join(left, 'union.mjs'), moduleSource(union))
    await rejects('SDK-FILES', 'union.mjs', drift)
    await rejects('SDK-FILES', 'union.mjs', () => generate(valid, left))
    compileClient(left)
  })

  const yaml = (bytes) => load((input) => Object.assign(input, { yaml: bytes }))
  const base = fixture('openapi.yaml').toString()
  await yaml(base)
  const header =
    '    get:\n      description: Security\n      security: *policy'
  const alias = base.replace('    get:', header)
  const anchor = (policy) => 'x-policy: &policy ' + policy + '\n' + alias
  await yaml(anchor('[]'))
  const remote =
    'paths:\n  /ping:\n    $ref: remote.yaml\nopenapi: 3.1.0\ninfo: { title: Probe, version: v1 }\n'
  const invalid = (id, at, data) => rejects(id, at, () => yaml(data))
  const missing = '#/paths/~1open~1ping/get/security/0/Missing'
  const truncated = '#/paths/~1ping/get/responses/200/ready:8'
  await invalid('SECURITY', missing, anchor('[{Missing: []}]'))
  await invalid('DESCRIPTION', truncated, fixture('truncated.yaml.txt'))
  await invalid('YAML', 'openapi.yaml:2', 'openapi: 3.1.0\nopenapi: 3.1.0\n')
  await invalid('REFERENCE', '#/paths/~1ping/$ref', remote)
  const duplicate = () => Buffer.from('{"commit":"one","commit":"two"}')
  await rejects('JSON', 'lock.json', () => artifact.validateArtifact(duplicate))
  await rejects('EXPOSURE', '#/webhooks/notification/get/operationId', () =>
    load(({ spec, policy: { operations } }) => {
      const notification = structuredClone(spec.paths['/open/ping'])
      spec.webhooks = { notification }
      notification.get.operationId = 'notification'
      operations.notification = operations.ping
    }),
  )
  console.log('Contract fixtures passed including SDK rebuild and dispatch')
}

async function checkReferences() {
  const ping = 'spec.paths./open/ping.get'
  const roots = {
    ping,
    event: 'events.events.0.dataSchema',
    schemas: 'spec.components.schemas',
    result: ping + '.responses.200.content.application/json.schema',
  }
  const keys = (field) =>
    Array.isArray(field)
      ? field
      : field.replace(/^[^.]+/, (k) => roots[k] ?? k).split('.')
  const ids = { source: 'manifest', oci: 'oci-manifest', policy: 'operations' }
  const path = ([file, ...parts]) => {
    const root = file === 'spec' ? '#' : (ids[file] ?? file) + '.json#'
    return root + parts.map(pointer).join('')
  }
  const groups = parse(fixture('references.yaml').toString())
  groups.push({ prefix: [], reject: JSON.parse(fixture('rejections.json')) })
  for (const { accept = {}, reject, prefix, document, ...setup } of groups) {
    const base = keys(prefix)
    const valid = Object.entries(setup)
    const internal = !document && valid.length > 0
    const run = (overrides = [], privateOnly = internal) =>
      load((input) => {
        if (document) Object.assign(input.spec.components.schemas, documents())
        for (const [field, value] of valid.concat(overrides)) {
          const parts = keys(field)
          const parent = parts.slice(0, -1).reduce((obj, k) => obj[k], input)
          const key = parts.at(-1)
          if (value === undefined || value === null)
            Reflect.deleteProperty(parent, key)
          else parent[key] = structuredClone(value)
        }
        if (privateOnly) input.policy.operations.ping = server
      })
    if (valid.length) await run()
    const relative = (field) =>
      Array.isArray(field) ? field : base.concat(field.split('.'))
    for (const [field, value] of Object.values(accept))
      await run([[relative(field), value]])
    for (const row of reject) {
      const [id, field, value, at] = document ? [document, ...row] : row
      const parts = relative(field)
      const patch = [[parts, value]]
      if (!internal && ['UNSUPPORTED', 'ERROR-RESPONSES'].includes(id))
        await run(patch, true)
      let where = path(parts)
      if (at === '..') where = path(parts.slice(0, -1))
      else if (at !== undefined) where = at.includes('#') ? at : path(base) + at
      await rejects(id, where, () => run(patch))
    }
  }
}
async function checkBundle(valid) {
  const { compareBase, checkAcknowledgements } = artifact
  await load(({ spec }) => {
    const { responses } = spec.paths['/open/ping'].get
    const failure = responses[400]
    spec.components.schemas.Problem = { $ref: '#/components/schemas/Error' }
    failure.content['application/json'].schema.$ref =
      '#/components/schemas/Problem'
    spec.components.responses = { Failure: structuredClone(failure) }
    responses['5XX'] = { $ref: '#/components/responses/Failure' }
  })
  for (const [method, route, at] of [
    ['head', '/open/ping', '~1open~1ping/head'],
    ['get', '/ping', '~1ping'],
  ]) {
    const run = (internal) =>
      load(({ spec, policy }) => {
        spec.paths = { [route]: { [method]: spec.paths['/open/ping'].get } }
        if (internal) policy.operations.ping = server
      })
    await run(true)
    await rejects('UNSUPPORTED', '#/paths/' + at, () => run(false))
  }
  const files = Object.keys(valid.meta.files)
  for (const name of ['oci-manifest.json', 'manifest.json', ...files]) {
    const mutate = (fn) => load(undefined, (files) => fn(files, name))
    await rejects('MISSING', name, () => mutate(Reflect.deleteProperty))
    await rejects('DIGEST', name, () =>
      mutate((files) => {
        files[name][0] ^= 1
      }),
    )
  }
  await rejects('DIGEST', 'manifest.json#/files/openapi.yaml', () =>
    load(({ source }) => {
      source.files = { ...valid.meta.files, 'openapi.yaml': '0'.repeat(64) }
    }),
  )
  await rejects('VERSION', 'events.json#/version', () =>
    load(({ events, source }) => {
      events.version = source.eventVersion = 4
    }),
  )
  for (const category of ['event', 'permission']) {
    const check = (kind, marked) =>
      load(({ diff, source }) => {
        diff.base = source.previousDigest = valid.pin.digest
        diff.changes = [{ category, kind, path: 'probe', detail: 'Change' }]
        if (marked) diff.breaking = diff.changes
      })
    const breaking = category === 'event' ? 'schema-breaking' : 'removed'
    for (const kind of ['added', breaking]) {
      const marked = kind === breaking
      await check(kind, marked)
      await rejects('DIFF', 'diff.json#/changes/0', () => check(kind, !marked))
    }
  }
  for (const [adjacent, changed, ok, bad] of [
    [true, false, 1, 2],
    [true, true, 2, 3],
    [false, false, 3, 2],
    [false, true, 4, 1],
  ]) {
    const check = async (version) => {
      const base = adjacent ? valid.pin.digest : digest('intermediate')
      const next = await load(({ diff, source, events }) => {
        diff.base = source.previousDigest = base
        events.version = source.eventVersion = version
        if (changed) events.events[0].requiredScope = 'read'
      })
      compareBase(valid, next)
    }
    await check(ok)
    await rejects('VERSION', 'events.json#/version', () => check(bad))
  }
  const updated = await load((input) => {
    const { spec, diff, source, permissions, events, policy } = input
    policy.events = []
    diff.base = source.previousDigest = digest('intermediate')
    const category = 'permission',
      kind = 'removed',
      detail = 'Removed'
    const removal = (path) => ({ category, kind, detail, path })
    diff.breaking = diff.changes = ['a', 'b'].map(removal)
    spec.components.schemas.Error.additionalProperties = true
    events.version = source.eventVersion = 2
    permissions[0] = 'other'
    spec.paths['/open/ping'].get.summary = 'New'
    events.events[0].requiredScope = 'read'
  })
  const required = compareBase(valid, updated)
  const locations = required.map((c) => c.path)
  assert.deepEqual(locations, [
    'diff.json#/breaking/0',
    'diff.json#/breaking/1',
    '#/components/schemas/Error',
    '#/paths/~1open~1ping/get',
    'events.json#/events/ping',
    'events.json#/version',
    'operations.json#/events',
    'permissions.json#/other',
    'permissions.json#/probe',
  ])
  checkAcknowledgements(required, structuredClone(required))
  const mismatch = (i, actual) =>
    rejects('BREAKING', 'acknowledgements.json#/' + i, () =>
      checkAcknowledgements(required, actual),
    )
  for (const i of required.keys()) await mismatch(i, required.toSpliced(i, 1))
  await mismatch(0, [{ ...required[0], digest: valid.pin.digest }])
}
