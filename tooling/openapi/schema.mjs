import SwaggerParser from '@apidevtools/swagger-parser'
import { createConfig, lintFromString } from '@redocly/openapi-core'
import Ajv2020 from 'ajv/dist/2020.js'
import formats from 'ajv-formats'
import { isPair, LineCounter, parseDocument, visit } from 'yaml'

export function fail(id, location, message) {
  throw new Error('CONTRACT-' + id + ' ' + location + ' — ' + message)
}

export function pointer(key) {
  return '/' + String(key).replaceAll('~', '~0').replaceAll('/', '~1')
}

export function validator(options = {}) {
  return formats(
    new Ajv2020({
      strict: true,
      strictTypes: false,
      strictRequired: false,
      inlineRefs: false,
      keywords: ['discriminator', 'xml', 'externalDocs', 'example'],
      ...options,
    }),
  )
}
function checked(path, action) {
  try {
    action()
  } catch (error) {
    fail('SCHEMA', path, error.message)
  }
}

// Instance data in examples, defaults, const and enum never enters this walk.
const containers =
  /^(properties|patternProperties|\$defs|definitions|dependentSchemas|allOf|anyOf|oneOf|prefixItems)$/
const single =
  /^(if|then|else|not|items|contains|propertyNames|additionalProperties|unevaluatedProperties|unevaluatedItems|contentSchema)$/
const inherited = /^(if|then|else|allOf|dependentSchemas)$/
const position =
  /^(properties|patternProperties|additionalProperties|prefixItems|items|contains)$/
export function* children(value) {
  if (typeof value === 'boolean') return
  for (const [keyword, member] of Object.entries(value)) {
    const suffix = pointer(keyword)
    if (containers.test(keyword)) {
      for (const [key, schema] of Object.entries(member ?? {}))
        yield { keyword, key, schema, suffix: suffix + pointer(key) }
    } else if (single.test(keyword)) yield { keyword, schema: member, suffix }
  }
}

export function collectSchemas(schemas, path, value) {
  if (schemas.has(path) || value === null) return
  if (!['object', 'boolean'].includes(typeof value)) return
  schemas.set(path, value)
  if (typeof value === 'boolean') return
  if (Object.hasOwn(value, 'dependencies'))
    fail('UNSUPPORTED', path + '/dependencies', 'Use dependentSchemas')
  for (const key of ['unevaluatedProperties', 'unevaluatedItems'])
    if (typeof value[key] === 'object')
      fail('UNSUPPORTED', path + pointer(key), 'Use a boolean schema')
  for (const { schema, suffix } of children(value))
    collectSchemas(schemas, path + suffix, schema)
}

export function validateSchemas(schemas, targets) {
  const ajv = targets ? validator() : validator({ keywords: [] })
  const base = targets ? '#' : schemas.keys().next().value
  const nested = new Set(),
    roots = new Set(),
    seen = new Set(),
    groups = new Set(),
    compared = new Set()
  const reference = (ref) =>
    typeof ref === 'string' && ref.startsWith('#/') ? base + ref.slice(1) : null
  for (const [path, value] of schemas) {
    if (value.pattern !== undefined)
      checked(path + '/pattern', () => new RegExp(value.pattern, 'u'))
    if (value.$ref !== undefined && !schemas.has(reference(value.$ref)))
      fail('REFERENCE', path + '/$ref', 'Use a bundled schema pointer')
    for (const { keyword, suffix, key } of children(value)) {
      if (keyword === 'patternProperties')
        checked(path + suffix, () => new RegExp(key, 'u'))
      if (!['contentSchema', '$defs', 'definitions'].includes(keyword))
        nested.add(path + suffix)
    }
  }
  for (const [path, value] of schemas)
    if (!nested.has(path) || targets?.has(path)) {
      roots.add(path)
      const id = targets ? path : '#' + path.slice(base.length)
      checked(path, () => ajv.addSchema(value, id))
    }
  function positive(paths, includeChoices = false) {
    for (const path of paths) {
      const value = schemas.get(path)
      if (value.$ref) paths.add(reference(value.$ref))
      for (const { keyword, suffix } of children(value)) {
        const variant = includeChoices && /^(oneOf|anyOf)$/.test(keyword)
        if ((inherited.test(keyword) || variant) && schemas.has(path + suffix))
          paths.add(path + suffix)
      }
    }
    return paths
  }
  const declares = (parts, key) =>
    [...parts].some((p) => Object.hasOwn(schemas.get(p).properties ?? {}, key))
  // Include constraints from other conjuncts only where they apply locally.
  function covering(parts, { keyword, key, suffix }) {
    const paths = new Set()
    for (const path of parts) {
      const schema = schemas.get(path)
      const direct = schemas.has(path + suffix)
      if (direct) paths.add(path + suffix)
      if (keyword === 'prefixItems' && !direct && schema.items !== undefined)
        paths.add(path + '/items')
      if (keyword !== 'properties') continue
      const patterns = Object.keys(schema.patternProperties ?? {})
      const matches = patterns.filter((p) => new RegExp(p, 'u').test(key))
      for (const p of matches)
        paths.add(path + '/patternProperties' + pointer(p))
      if (!direct && !matches.length && schema.additionalProperties)
        paths.add(path + '/additionalProperties')
    }
    return paths
  }
  const sorted = (set) => [...set].sort((a, b) => a.localeCompare(b))
  function alternatives(variants) {
    if (variants.length < 2) return
    const id = JSON.stringify(variants.map(sorted))
    if (compared.has(id)) return
    compared.add(id)
    const slots = new Map()
    let declared
    for (const paths of variants) {
      let named, free, dictionary
      for (const path of positive(paths, true)) {
        const value = schemas.get(path)
        const { type, additionalProperties: map } = value
        const constrained = value.required || value.dependentRequired
        if (typeof map === 'object') dictionary = path
        else if (value.properties || value.patternProperties) named = path
        else if (
          map ||
          (value && !Object.keys(value).length) ||
          ([type].flat().includes('object') && !constrained && map !== false)
        )
          free = path
        for (const field of children(value))
          if (position.test(field.keyword)) slots.set(field.suffix, field)
      }
      const at = dictionary ?? named ?? free
      if (!at) continue
      if (declared !== undefined && declared !== (at === named))
        fail('UNSUPPORTED', at, 'Separate declared and free objects')
      declared = at === named
    }
    for (const field of slots.values())
      alternatives(
        variants.map((v) => covering(v, field)).filter((v) => v.size),
      )
  }
  // Only positive constraints propagate outwards. A branch sees those constraints
  // at the current position and at every corresponding nested position.
  function check(parts, outer = new Set(), context = new Set()) {
    const group = JSON.stringify([sorted(parts), sorted(context)])
    if (groups.has(group)) return
    groups.add(group)
    const slots = new Map(),
      branches = []
    const requireName = (key, at) => {
      if (!declares(parts, key) && !declares(context, key))
        fail('REQUIRED', at, 'Declare property ' + key)
    }
    let tuple, contains, finite, fixed
    for (const path of parts) {
      seen.add(path)
      const value = schemas.get(path)
      if (value.prefixItems) tuple = true
      if (value.items === false) finite = true
      if (
        value.additionalProperties === false &&
        value.properties &&
        !value.patternProperties
      )
        fixed = true
      if (value.contains !== undefined) contains = path + '/contains'
      const choices = { oneOf: [], anyOf: [] }
      for (const field of children(value)) {
        const { keyword, suffix } = field
        const child = path + suffix
        if (!nested.has(child) || parts.has(child)) continue
        if (['oneOf', 'anyOf', 'not'].includes(keyword)) {
          if (!outer.has(path)) branches.push(child)
          if (keyword !== 'not') choices[keyword].push(child)
        } else slots.set(suffix, field)
      }
      if (outer.has(path)) continue
      const { required, dependentRequired, discriminator } = value
      for (const group of Object.values(choices))
        alternatives(group.map((choice) => new Set([choice])))
      if (value.then && value.else)
        alternatives([new Set([path + '/then']), new Set([path + '/else'])])
      required?.forEach((key, i) => requireName(key, path + '/required/' + i))
      for (const [key, names] of Object.entries(dependentRequired ?? {})) {
        const at = path + '/dependentRequired' + pointer(key)
        requireName(key, at)
        names.forEach((name, i) => requireName(name, at + '/' + i))
      }
      if (discriminator) {
        const { propertyName: key, mapping } = discriminator
        const at = path + '/discriminator/propertyName'
        const targets = Object.values(mapping ?? {}).map(reference)
        targets.push(...choices.oneOf, ...choices.anyOf)
        for (const target of targets.length ? targets : [path]) {
          const partsAtUse = new Set([...parts, target])
          if (!schemas.has(target) || !declares(positive(partsAtUse), key))
            fail('DISCRIMINATOR', at, 'Declare ' + key + ' in ' + target)
        }
      }
    }
    if (tuple && contains)
      fail('UNSUPPORTED', contains, 'Use contains without prefixItems')
    // A contains predicate may name fields from any item variant. Keep those
    // declarations separate so item variants cannot borrow from each other.
    for (const [slot, field] of slots) {
      // A closed conjunct leaves no wildcard values beyond the concrete slots.
      if (slot === '/items' && tuple && finite) continue
      if (slot === '/additionalProperties' && fixed) continue
      const positions = covering(parts, field)
      const names = covering(context, field)
      if (slot === '/contains')
        for (const p of parts)
          if (schemas.has(p + '/items')) names.add(p + '/items')
      check(positive(positions), new Set(), positive(names, true))
    }
    for (const branch of branches)
      check(positive(new Set([...parts, branch])), parts, context)
  }
  // Standalone callers precede referenced constraints. Revisit shared targets
  // for each distinct set of enclosing declarations, stopping recursive groups.
  const pending = new Set(schemas.keys()),
    order = []
  function visit(path) {
    if (!pending.delete(path)) return
    const value = schemas.get(path)
    if (value.$ref) visit(reference(value.$ref))
    for (const { suffix } of children(value))
      if (nested.has(path + suffix)) visit(path + suffix)
    if (roots.has(path)) order.push(path)
  }
  for (const path of pending) visit(path)
  for (const path of order.reverse())
    if (!seen.has(path)) check(positive(new Set([path])))
  for (const path of new Set([...(targets ?? []), ...roots]))
    checked(path, () => ajv.compile(schemas.get(path)))
}

const rules = {
  'info-license': 'off', // The publisher does not license this private artifact for redistribution.
  'tag-description': 'off', // Tag documentation is for the publisher to review.
  'operation-summary': 'off', // Summaries affect publisher documentation only.
  'no-unused-components': 'off', // Unused components cannot affect callable operations.
  'operation-4xx-response': 'off', // Browser authorization checks the transport's error contract.
  'no-ambiguous-paths': 'error',
  'no-enum-type-mismatch': 'error',
  'no-invalid-media-type-examples': 'error',
  'no-invalid-schema-examples': 'error',
  'spec-components-invalid-map-name': 'error',
  'spec-strict-refs': 'error',
  'no-path-trailing-slash': 'error',
  'no-undefined-server-variable': 'error',
  'aster/registry': 'error',
}

async function inspect(api) {
  const schemas = new Map()
  const targets = new Set()
  const operations = []
  const links = []
  const direct = new Map()
  const instances = new Set()
  const refs = new Map()
  const aliases = new Map()
  const registry = () => ({
    any(value, { type, location }) {
      if (!value || typeof value !== 'object') return
      if (
        type.properties.description &&
        typeof value.description === 'string' &&
        !value.description.trim()
      )
        fail(
          'DESCRIPTION',
          location.child('description').pointer,
          'Supply the complete description',
        )
      for (const key of Object.keys(value))
        if (
          type.properties[key]?.isExample ||
          (type.name === 'Schema' &&
            ['examples', 'default', 'const', 'enum'].includes(key))
        )
          instances.add(location.child(key).pointer)
    },
    Paths(paths) {
      for (const [path, item] of Object.entries(paths)) direct.set(item, path)
    },
    Operation(data, { parent: item, key: method, location, resolve }) {
      const parameters = new Set()
      const shared = item.parameters ?? []
      for (const raw of shared.concat(data.parameters ?? [])) {
        const { node } = resolve(raw)
        if (node) parameters.add(node.in + '.' + node.name)
      }
      const used = new Set()
      for (const raw of Object.values(data.responses ?? {}))
        for (const link of Object.values(resolve(raw).node?.links ?? {}))
          used.add(resolve(link).node)
      operations.push({
        resolve,
        parameters,
        links: used,
        data,
        item,
        method,
        path: direct.get(item),
        location: location.pointer + '/operationId',
      })
    },
    Link(value, { location }) {
      links.push([location.pointer, value])
    },
    SecurityRequirement(value, { location }) {
      for (const name of Object.keys(value))
        if (!Object.hasOwn(api.components?.securitySchemes ?? {}, name))
          fail('SECURITY', location.child(name).pointer, 'Declare the scheme')
    },
    Parameter(value, { location }) {
      if (value.in === 'path' && value.required !== true)
        fail('PARAMETER', location.pointer, 'Require path parameters')
    },
    Schema(value, { location }) {
      collectSchemas(schemas, location.pointer, value)
    },
    ref(value, { location, type, parent, key }) {
      const path = location.pointer
      refs.set(path, value.$ref)
      if (!value.$ref.startsWith('#/'))
        fail(
          'REFERENCE',
          (aliases.get(path)?.path ?? path) + '/$ref',
          'Use a local JSON Pointer',
        )
      if (type.name === 'Schema') {
        if (typeof parent === 'object' && typeof parent[key] !== 'string')
          collectSchemas(schemas, path, value)
        targets.add(value.$ref)
      } else if (
        type.name === 'PathItem' &&
        parent &&
        path.startsWith('#/paths/')
      )
        fail('REFERENCE', path + '/$ref', 'Inline the public path')
    },
  })
  // Redocly walks the resolved target just once. Expose sibling constraints
  // through conjunctions in its private document, then restore the raw refs.
  function split(value, path) {
    if (!value || typeof value !== 'object') return
    for (const { schema, suffix } of children(value))
      split(schema, path + suffix)
    if (
      value.$ref &&
      Object.keys(value).length > 1 &&
      (value.allOf === undefined ||
        (Array.isArray(value.allOf) && value.allOf.length))
    ) {
      const list = (value.allOf ??= [])
      aliases.set(path + '/allOf/' + list.length, { value, path })
      list.push({ $ref: value.$ref })
      Reflect.deleteProperty(value, '$ref')
    }
  }
  const siblings = () => ({
    ref(value, { location, type }) {
      if (type.name === 'Schema') split(value, location.pointer)
    },
  })
  const config = await createConfig({
    extends: ['recommended-strict'],
    plugins: [
      {
        id: 'aster',
        rules: { oas3: { registry } },
        preprocessors: { oas3: { siblings } },
      },
    ],
    preprocessors: { 'aster/siblings': 'on' },
    rules,
    resolve: { doNotResolveExamples: true },
  })
  const issues = await lintFromString({
    source: JSON.stringify(api),
    config,
    externalRefResolver: {
      resolveDocument() {
        throw Error('Expected a bundled contract')
      },
    },
  })
  for (const [key, { value }] of aliases) {
    schemas.delete(key)
    value.$ref = value.allOf.pop().$ref
    if (!value.allOf.length) Reflect.deleteProperty(value, 'allOf')
  }
  if (!operations.length)
    fail('EMPTY', '#/paths', 'Expected at least one operation')
  if (issues.length) {
    const issue =
      issues.findLast((i) => i.ruleId === 'no-unresolved-refs') ?? issues[0]
    const raw = issue.location[0].pointer
    const path = aliases.get(raw)?.path ?? raw
    const id = issue.ruleId
    if (id === 'no-unresolved-refs')
      fail(
        'REFERENCE',
        path.includes('/discriminator/mapping/') ? path : path + '/$ref',
        issue.message,
      )
    if (id === 'operation-operationId') fail('ID', path, issue.message)
    if (id === 'path-parameters-defined')
      fail('PARAMETER', path.replace(/\/(name|parameters)$/, ''), issue.message)
    if (id === 'no-identical-paths') fail('PATH', path, issue.message)
    if (
      id === 'struct' &&
      path.endsWith('/type') &&
      schemas.has(path.slice(0, -5))
    )
      fail('SCHEMA', path.slice(0, -5), issue.message)
    fail(
      'OPENAPI',
      path,
      issues
        .map((i) => i.ruleId + ' ' + i.location[0].pointer + ' ' + i.message)
        .join('\n'),
    )
  }
  for (const [path, link] of links) {
    const byId = Object.hasOwn(link, 'operationId')
    const key = byId ? 'operationId' : 'operationRef'
    const target = operations.find(({ data, location }) =>
      byId
        ? data.operationId === link.operationId
        : location === link.operationRef + '/operationId',
    )
    if (!target || byId === Object.hasOwn(link, 'operationRef'))
      fail('LINK', path + pointer(key), 'Target one registered operation')
    for (const field of ['server', 'requestBody'])
      if (Object.hasOwn(link, field))
        fail('UNSUPPORTED', path + pointer(field), 'Use parameter links only')
    for (const [name, expression] of Object.entries(link.parameters ?? {})) {
      const at = path + '/parameters' + pointer(name)
      const matches = [...target.parameters].filter(
        (p) => p === name || p.slice(p.indexOf('.') + 1) === name,
      )
      if (matches.length !== 1)
        fail('LINK', at, 'Identify a unique target parameter')
      if (
        typeof expression !== 'string' ||
        !/^\$request\.(query|header|path)\.[\w-]+$/.test(expression)
      )
        fail('UNSUPPORTED', at, 'Use a request parameter expression')
      const callers = operations.filter((op) => op.links.has(link))
      if (
        !callers.length ||
        callers.some((op) => !op.parameters.has(expression.slice(9)))
      )
        fail('LINK', at, 'Declare the source request parameter')
    }
  }
  validateSchemas(schemas, targets)
  function excludedPathMatcher(path) {
    if (!instances.size) return false
    let here = '#'
    for (const segment of path.slice(2).split('/'))
      here = (refs.get(here) ?? here) + '/' + segment
    return instances.has(here) || instances.has(path)
  }
  return { operations, excludedPathMatcher }
}

export async function validateSnapshot(bytes) {
  const lineCounter = new LineCounter()
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  const doc = parseDocument(text, {
    strict: true,
    uniqueKeys: true,
    lineCounter,
  })
  const error = doc.errors[0] ?? doc.warnings[0]
  if (error)
    fail('YAML', 'openapi.yaml:' + error.linePos?.[0]?.line, error.message)
  // A stray comma in flow YAML can become a second field without a value.
  visit(doc, {
    Pair(_, pair, ancestors) {
      if (pair.value) return
      const path = [...ancestors, pair]
        .filter(isPair)
        .reduce((p, item) => p + pointer(item.key.value), '#')
      fail(
        'DESCRIPTION',
        path + ':' + lineCounter.linePos(pair.key.range[0]).line,
        'Check for a truncated description',
      )
    },
  })
  let api
  try {
    api = doc.toJS({ maxAliasCount: 100 })
    JSON.stringify(api)
  } catch (error) {
    fail('YAML', 'openapi.yaml', error.message)
  }
  if (api?.swagger !== undefined || !/^3\.1\.\d+$/.test(api?.openapi))
    fail('VERSION', '#/openapi', 'Expected OpenAPI 3.1')
  const { operations, excludedPathMatcher } = await inspect(api)
  try {
    await SwaggerParser.validate(structuredClone(api), {
      resolve: { external: false },
      dereference: { excludedPathMatcher },
    })
  } catch (error) {
    const path = error.details?.[0]?.instancePath ?? ''
    fail('OPENAPI', '#' + path, error.message)
  }
  return { api, operations }
}
