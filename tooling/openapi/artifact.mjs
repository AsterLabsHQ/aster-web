import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { fail, pointer, validateSnapshot } from './schema.mjs'
import * as io from './bundle.mjs'
const { label, compare, ordered, readBundle, sha256, canonical } = io

const errorPath = '#/components/schemas/Error'
const operationsPath = 'operations.json#/operations'
const eventsPath = 'operations.json#/events'
const server = z.strictObject({ browser: z.literal(false) })
const operation = z.strictObject({
  browser: z.literal(true),
  preconditions: z.array(
    z.enum([
      'workItemRevision',
      'expectedConfigRevision',
      'submissionRevision',
      'attempt',
    ]),
  ),
  csrf: z.boolean(),
  timeoutMs: z.number().int().positive().max(2147483647),
  idempotency: z.boolean(),
  conflicts: z.record(
    label,
    z.enum(['diff', 'rebuild', 'repreview', 'blocked', 'stop']),
  ),
  response: z.enum(['json', 'empty', 'binary', 'text', 'stream', 'redirect']),
})
const grant = z.discriminatedUnion('browser', [server, operation])
const grants = z.strictObject({
  operations: z.record(label, grant),
  events: z.array(label),
})

function browserOperation(api, target, policy, projectable) {
  const { path, method, item, data, resolve } = target
  const location = operationsPath + pointer(data.operationId)
  const endpoint = '#/paths' + pointer(path)
  const entry = endpoint + '/' + method
  const responses = entry + '/responses'
  const jsonType = 'application/json'
  const rule = 'ERROR-RESPONSES'
  const post = method === 'post'
  if (!Object.keys(data.responses).some((key) => /^4(\d\d|XX)$/.test(key)))
    fail(rule, responses, 'Declare at least one 4xx response')
  for (const [status, raw] of Object.entries(data.responses)) {
    if (status === '200') continue
    if (!/^[45](\d\d|XX)$/.test(status)) unsupported(responses)
    const { node, location: source } = resolve(raw)
    const at = raw.$ref ? source.pointer : responses + pointer(status)
    const media = at + '/content' + pointer(jsonType)
    const { content } = node
    if (!content?.[jsonType]) fail(rule, media, 'Declare application/json')
    if (Object.keys(content).length !== 1)
      fail(rule, at + '/content', 'Use only application/json')
    const { schema } = content[jsonType]
    const ref = resolve(schema).location?.pointer
    if (ref !== errorPath || Object.keys(schema).length !== 1)
      fail(rule, media + '/schema', 'Reference the public Error schema')
  }
  function unsupported(where) {
    fail('UNSUPPORTED', where, 'Implement and test before browser exposure')
  }
  if (!post && method !== 'get') unsupported(entry)
  if (!/^\/open\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(path))
    unsupported(endpoint)
  if (policy.csrf !== post) unsupported(location + '/csrf')
  if (policy.response !== 'json') unsupported(location + '/response')
  const servers = data.servers ?? item.servers ?? api.servers
  if (
    item.parameters?.length ||
    data.parameters?.length ||
    (post ? !data.requestBody?.required : data.requestBody) ||
    data.callbacks ||
    (data.security ?? api.security)?.length ||
    !isDeepStrictEqual(servers, [{ url: '/' }])
  )
    unsupported(entry)
  if (
    policy.preconditions.length ||
    policy.idempotency !== post ||
    Object.keys(policy.conflicts).length
  )
    unsupported(location)
  function body(content, at) {
    const schema = content?.[jsonType]?.schema
    if (schema === undefined || Object.keys(content).length !== 1)
      unsupported(at)
    return schema
  }
  const schema = body(data.responses[200]?.content, responses)
  const request = data.requestBody && body(data.requestBody.content, entry)
  const suffix = '/content/application~1json/schema'
  projectable(responses + '/200' + suffix)
  if (post) projectable(entry + '/requestBody' + suffix)
  const verb = method.toUpperCase()
  return { ...policy, method: verb, path, statuses: [200], schema, request }
}

function checkError(schema) {
  const required = schema?.required?.toSorted(compare)
  const fields = ['code', 'message']
  if (schema?.type !== 'object' || !isDeepStrictEqual(required, fields))
    fail('ERROR', errorPath, 'Require code and message')
  for (const key of [...fields, 'requestId', 'details']) {
    const type = key === 'details' ? 'object' : 'string'
    if (schema.properties?.[key]?.type !== type)
      fail('ERROR', errorPath + '/properties/' + key, 'Expected ' + type)
  }
}

export async function validateArtifact(read) {
  const { bytes, policy, ...bundle } = readBundle(read, grants)
  const { operations: registry, events } = policy
  const { api, operations, projectable } = await validateSnapshot(bytes)
  checkError(api.components?.schemas?.Error)
  projectable(errorPath)
  ordered(events, eventsPath)
  const catalog = new Map(bundle.events.events.map((e) => [e.name, e]))
  const browserEvents = events.map((name, i) => {
    if (!catalog.has(name))
      fail('ORPHAN', eventsPath + pointer(i), 'Remove unknown event ' + name)
    return catalog.get(name)
  })
  const ids = new Set()
  const browser = Object.create(null)
  for (const endpoint of operations) {
    const { path, data, location } = endpoint
    const id = data.operationId
    if (!id?.trim() || ids.has(id))
      fail('ID', location, 'Supply a unique operationId')
    if (!Object.hasOwn(registry, id))
      fail('UNREGISTERED', location, 'Register ' + id)
    ids.add(id)
    if (registry[id].browser) {
      if (!path) fail('EXPOSURE', location, 'Expose only direct paths')
      browser[id] = browserOperation(api, endpoint, registry[id], projectable)
    }
  }
  for (const id of Object.keys(registry))
    if (!ids.has(id))
      fail('ORPHAN', operationsPath + pointer(id), 'Remove stale operation')
  return { api, registry, browser, browserEvents, ...bundle }
}

function inventory({ api, registry, browserEvents, permissions, events }) {
  const entries = new Map()
  function add(group, path) {
    for (const [name, item] of Object.entries(group ?? {}))
      entries.set(path + pointer(name), item)
  }
  const { paths, components, ...metadata } = api
  add(metadata, '#')
  for (const [path, item] of Object.entries(paths ?? {}))
    add(item, '#/paths' + pointer(path))
  for (const [kind, items] of Object.entries(components ?? {}))
    add(items, '#/components' + pointer(kind))
  add(registry, operationsPath)
  entries.set(
    eventsPath,
    browserEvents.map((e) => e.name),
  )
  for (const id of permissions)
    entries.set('permissions.json#' + pointer(id), true)
  entries.set('events.json#/version', events.version)
  for (const e of events.events)
    entries.set('events.json#/events' + pointer(e.name), e)
  return entries
}

// Compare the actual consumer pins even when several publisher versions were skipped.
export function compareBase(previous, next) {
  const required = next.diff.breaking.map((entry, i) => ({
    digest: next.pin.digest,
    path: 'diff.json#/breaking/' + i,
    entry,
  }))
  if (!previous) return required
  const delta = next.events.version - previous.events.version
  const changed = !isDeepStrictEqual(previous.events.events, next.events.events)
  // Across skipped releases the catalog may change and later return to its prior content.
  if (
    next.meta.previousDigest === previous.pin.digest
      ? delta !== Number(changed)
      : delta < 0 || (changed ? delta === 0 : delta === 1)
  )
    fail('VERSION', 'events.json#/version', 'Match catalog changes')
  const before = inventory(previous)
  const after = inventory(next)
  const hash = (value) =>
    value === undefined ? null : sha256(canonical(value))
  const paths = new Set([...before.keys(), ...after.keys()])
  for (const path of [...paths].sort(compare)) {
    const left = before.get(path)
    const right = after.get(path)
    if (!isDeepStrictEqual(left, right))
      required.push({
        digest: next.pin.digest,
        base: previous.pin.digest,
        path,
        from: hash(left),
        to: hash(right),
      })
  }
  return required
}

export function checkAcknowledgements(required, actual) {
  for (let i = 0; i < Math.max(actual.length, required.length); i++) {
    if (!isDeepStrictEqual(required[i], actual[i]))
      fail(
        'BREAKING',
        'acknowledgements.json#/' + i,
        'Review each change: ' + JSON.stringify(required),
      )
  }
}
