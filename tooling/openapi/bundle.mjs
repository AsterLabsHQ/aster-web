import { createHash } from 'node:crypto'
import { parseDocument } from 'yaml'
import { z } from 'zod'
import { collectSchemas, fail, pointer, validateSchemas } from './schema.mjs'

export const sha256 = (bytes) =>
  createHash('sha256').update(bytes).digest('hex')
export const label = z
  .string()
  .min(1)
  .refine((value) => value === value.trim())
const hash = z.string().regex(/^[0-9a-f]{64}$/)
const digest = z.string().regex(/^sha256:[0-9a-f]{64}$/)
const commit = z.string().regex(/^(?!0+$)[0-9a-f]{40}$/)
const version = z.int().positive()
const repository = 'AsterLabsHQ/aster-server'
const lock = z.strictObject({
  ref: z.literal('ghcr.io/asterlabshq/aster-server-contract'),
  digest,
})
const names = [
  'manifest.json',
  'openapi.yaml',
  'permissions.json',
  'events.json',
  'diff.json',
]
const annotation = 'org.opencontainers.image.'
const manifest = z.strictObject({
  schemaVersion: z.literal(1),
  repository: z.literal(repository),
  commit,
  committedAt: z.iso.datetime(),
  files: z.record(z.enum(names.slice(1)), hash),
  eventVersion: version,
  previousDigest: digest.nullable(),
  tools: z.strictObject({
    contractpack: commit,
    oras: label,
    go: label,
    oasdiff: label,
  }),
})
const oci = z.strictObject({
  schemaVersion: z.literal(2),
  mediaType: z.literal('application/vnd.oci.image.manifest.v1+json'),
  artifactType: z.literal('application/vnd.asterlabs.contract.v1'),
  config: z.strictObject({
    mediaType: z.literal('application/vnd.oci.empty.v1+json'),
    digest: z.literal('sha256:' + sha256('{}')),
    size: z.literal(2),
    data: z.literal('e30='),
  }),
  layers: z.tuple(
    names.map((name) =>
      z.strictObject({
        digest,
        size: version,
        mediaType: z.literal(
          name.endsWith('.yaml') ? 'application/yaml' : 'application/json',
        ),
        annotations: z.strictObject({
          [annotation + 'title']: z.literal(name),
        }),
      }),
    ),
  ),
  annotations: z.strictObject({
    [annotation + 'source']: z.literal('https://github.com/' + repository),
    [annotation + 'created']: z.iso.datetime(),
    [annotation + 'revision']: commit,
  }),
})
const event = z.strictObject({
  name: label,
  requiredScope: label,
  schemaVersion: version,
  dataSchema: z.record(label, z.unknown()),
})
const entry = { path: label, kind: label, detail: label }
const changes = z.array(
  z.discriminatedUnion('category', [
    z.strictObject({
      ...entry,
      category: z.literal('http'),
      operationId: z.string(),
    }),
    z.strictObject({
      ...entry,
      category: z.literal('permission'),
      kind: z.enum(['added', 'removed']),
    }),
    z.strictObject({
      ...entry,
      category: z.literal('event'),
      kind: z.enum(['added', 'removed', 'schema-breaking', 'schema-changed']),
    }),
  ]),
)
export const compare = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))
export function canonical(value) {
  function encode(v, pad) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v)
    const next = pad + '  '
    const array = Array.isArray(v)
    const members = array
      ? v.map((item) => encode(item, next))
      : Object.keys(v)
          .sort(compare)
          .map((key) => JSON.stringify(key) + ': ' + encode(v[key], next))
    const body = members.length
      ? '\n' + next + members.join(',\n' + next) + '\n' + pad
      : ''
    return array ? '[' + body + ']' : '{' + body + '}'
  }
  return Buffer.from(encode(value, '') + '\n')
}
export function json(read, name, schema, sorted = false) {
  const bytes = read(name)
  if (!bytes)
    fail('MISSING', name, 'Provide the complete contract bundle and policy')
  let parsed
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    parsed = JSON.parse(text)
    if (!sorted && parseDocument(text, { uniqueKeys: true }).errors.length)
      throw Error()
  } catch {
    fail('JSON', name, 'Expected unique UTF-8 JSON')
  }
  if (sorted && !canonical(parsed).equals(bytes))
    fail('CANONICAL', name, 'Use the published canonical bytes')
  const result = schema.safeParse(parsed)
  if (!result.success) {
    const issue = result.error.issues[0]
    fail(
      'METADATA',
      name + '#' + issue.path.map(pointer).join(''),
      issue.message,
    )
  }
  return result.data
}
export function ordered(values, path) {
  values.forEach((value, i) => {
    if (i && compare(values[i - 1], value) >= 0)
      fail(
        'ORDER',
        path + pointer(i),
        'Sort entries by byte order without duplicates',
      )
  })
}
export function readBundle(read) {
  const pin = json(read, 'lock.json', lock)
  const files = new Map()
  function check(name, expected, size) {
    const bytes = read(name)
    if (!bytes) fail('MISSING', name, 'Supply the pinned artifact directory')
    if (
      (size !== undefined && bytes.length !== size) ||
      'sha256:' + sha256(bytes) !== expected
    )
      fail('DIGEST', name, 'Check raw file size and SHA-256')
    files.set(name, bytes)
  }
  const file = files.get.bind(files)
  const raw = 'oci-manifest.json'
  check(raw, pin.digest)
  const { layers, annotations } = json(file, raw, oci)
  names.forEach((name, i) => check(name, layers[i].digest, layers[i].size))
  const meta = json(file, names[0], manifest, true)
  for (const name of names.slice(1))
    if (sha256(file(name)) !== meta.files[name])
      fail(
        'DIGEST',
        'manifest.json#/files/' + name,
        'Check the published file hashes',
      )
  for (const [key, value] of [
    ['revision', meta.commit],
    ['created', meta.committedAt],
  ])
    if (annotations[annotation + key] !== value)
      fail(
        'ANNOTATION',
        raw + '#/annotations/' + annotation + key,
        'Match manifest.json',
      )
  if (meta.tools.contractpack !== meta.commit)
    fail(
      'METADATA',
      'manifest.json#/tools/contractpack',
      'Match the source commit',
    )
  const permissions = json(file, names[2], z.array(label).nonempty(), true)
  ordered(permissions, 'permissions.json#')
  const events = json(
    file,
    names[3],
    z.strictObject({
      version: z.literal(meta.eventVersion),
      events: z.array(event).nonempty(),
    }),
    true,
  )
  if (!meta.previousDigest && events.version !== 1)
    fail('VERSION', 'events.json#/version', 'Start the catalog at version one')
  ordered(
    events.events.map((e) => e.name),
    'events.json#/events',
  )
  events.events.forEach(({ dataSchema }, i) => {
    const path = 'events.json#/events/' + i + '/dataSchema'
    const schemas = new Map()
    collectSchemas(schemas, path, dataSchema)
    for (const [here, schema] of schemas) {
      for (const key of ['$dynamicRef', '$recursiveRef'])
        if (Object.hasOwn(schema, key))
          fail(
            'REFERENCE',
            here + pointer(key),
            'Use local event schema pointers',
          )
      if (Array.isArray(schema.required)) {
        if (!schema.required.length)
          fail('ORDER', here + '/required', 'Omit empty required lists')
        if (schema.required.every((name) => typeof name === 'string'))
          ordered(schema.required, here + '/required')
      }
    }
    validateSchemas(schemas)
  })
  const diff = json(
    file,
    names[4],
    z.strictObject({
      schemaVersion: z.literal(1),
      base: z.literal(meta.previousDigest),
      changes,
      breaking: changes,
    }),
    true,
  )
  for (const key of ['changes', 'breaking'])
    ordered(
      diff[key].map((e) =>
        [e.category, e.path, e.kind, e.detail, e.operationId].join('\0'),
      ),
      'diff.json#/' + key,
    )
  if (!diff.base && diff.changes.length)
    fail('DIFF', 'diff.json#/changes', 'Initial releases have no predecessor')
  const all = new Set(diff.changes.map((e) => JSON.stringify(e)))
  diff.breaking.forEach((change, i) => {
    if (!all.has(JSON.stringify(change)))
      fail('DIFF', 'diff.json#/breaking/' + i, 'Declare the change in changes')
  })
  const breaking = new Set(diff.breaking.map((e) => JSON.stringify(e)))
  diff.changes.forEach((change, i) => {
    if (
      change.category !== 'http' &&
      breaking.has(JSON.stringify(change)) !==
        ['removed', 'schema-breaking'].includes(change.kind)
    )
      fail(
        'DIFF',
        'diff.json#/changes/' + i,
        'Match the breaking classification',
      )
  })
  return { pin, meta, permissions, events, diff, bytes: file(names[1]) }
}
