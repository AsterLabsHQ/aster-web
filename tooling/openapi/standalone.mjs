import standalone from 'ajv/dist/standalone/index.js'
import * as model from './schema.mjs'
const { children, fail, named, pointer, validator } = model

// Inline each use independently. Keep the referenced constraint separate so
// additionalProperties stays local and outer unevaluatedProperties sees annotations.
export function resolveSchema(root, document, components) {
  const active = new Set()
  function expand(node) {
    if (typeof node === 'boolean') return node
    const { $ref, ...copy } = structuredClone(node)
    delete copy.$defs
    delete copy.definitions
    for (const { keyword, key, schema } of children(copy)) {
      if (key === undefined) copy[keyword] = expand(schema)
      else copy[keyword][key] = expand(schema)
    }
    if ($ref) {
      if (active.has($ref))
        fail('UNSUPPORTED', $ref, 'Recursive SDK projection')
      active.add($ref)
      const parts = $ref
        .slice(2)
        .split('/')
        .map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'))
      const target = parts.reduce((item, key) => item[key], document)
      if (components && parts[0] === 'components' && parts[1] === 'schemas')
        components[parts[2]] = document.components.schemas[parts[2]]
      copy.allOf = [expand(target), ...(copy.allOf ?? [])]
      active.delete($ref)
    }
    return copy
  }
  return expand(root)
}

// Resolve overlapping constraints at the actual property name or array index.
function plan(root, predicate) {
  const schemas = new Map()
  model.collectSchemas(schemas, '#', root)
  const { records, lists } = model.projection(schemas, '#')('#')
  function visit(path) {
    const fields = []
    const node = schemas.get(path)
    const { properties = {}, patternProperties = {} } = node
    if (records.has(path) && named(node)) fields.push(['object'])
    for (const { keyword: k, key, schema, suffix } of children(node)) {
      const nested = () => visit(path + suffix)
      const field = (filter) => fields.push([k, filter, nested()])
      if (/^(allOf|anyOf|oneOf|if|then|else|dependentSchemas)$/.test(k))
        fields.push(...nested())
      else if (lists.has(path) && k === 'contains') field(predicate(schema))
      else if (lists.has(path) && k === 'items')
        field(node.prefixItems?.length ?? 0)
      else if (lists.has(path) && k === 'prefixItems') field(key)
      else if (!records.has(path)) continue
      else if (k === 'additionalProperties' && typeof schema === 'object')
        field([Object.keys(properties), Object.keys(patternProperties)])
      else if (k === 'properties' || k === 'patternProperties') field(key)
    }
    return fields
  }
  return visit('#')
}

// With a request path, return the first undeclared pointer instead of copying.
function project(value, fields, predicates, path) {
  const read = path === undefined
  if (!fields.length || value === null || typeof value !== 'object')
    return read ? value : undefined
  const array = Array.isArray(value)
  const named = !array && fields.some(([k]) => k === 'object')
  const output = []
  for (const [key, child] of Object.entries(value)) {
    const matchesPattern = (name) => new RegExp(name, 'u').test(key)
    const matches = fields.filter(([k, name]) => {
      if (array) {
        if (k === 'prefixItems') return key === name
        return k === 'contains'
          ? predicates[name](child)
          : k === 'items' && Number(key) >= name
      }
      if (k === 'additionalProperties')
        return !name[0].includes(key) && !name[1].some(matchesPattern)
      if (k === 'properties') return name === key
      return k === 'patternProperties' && matchesPattern(name)
    })
    if (!matches.length && named) {
      if (!read) return path + pointer(key)
      continue
    }
    const nested = matches.flatMap(([, , fields]) => fields)
    const at = read ? undefined : path + pointer(key)
    const next = project(child, nested, predicates, at)
    if (read) output.push([key, next])
    else if (next !== undefined) return next
  }
  if (read) return array ? output.map(([, v]) => v) : Object.fromEntries(output)
}

export function moduleSource(schema, request = false) {
  const ajv = validator({
    code: { source: true, esm: true },
    ownProperties: true,
    allErrors: true,
  })
  const imports = new Set()
  ajv.addSchema(schema, 'root')
  const ids = { original: 'root' }
  const tests = []
  function predicate(child) {
    const name = 'match' + tests.length
    ajv.addSchema(child, name)
    ids[name] = name
    return tests.push(name) - 1
  }
  const fields = JSON.stringify(plan(schema, predicate))
  const source = standalone(ajv, ids).replace(
    /require\("ajv(?:\/dist\/runtime\/(equal|ucs2length)|-formats\/dist\/formats)"\)\.(default|fullFormats)/g,
    (_, helper, member) => {
      imports.add(helper ?? member)
      return helper ? helper + '.default' : member
    },
  )
  if (/\brequire\(|\beval\(|new Function\(/.test(source))
    fail('UNSUPPORTED', '#', 'Unregistered standalone helper')
  const helpers = [...imports].join(',')
  const header = helpers
    ? `import {${helpers}} from '@aster/transport/runtime'\n`
    : ''
  const api = request
    ? `export function validate(value) {
 if (!original(value)) { validate.errors=original.errors; return false }
 const instancePath=project(value,fields,predicates,'')
 validate.errors=instancePath===undefined ? null : [{keyword:'undeclared',instancePath}]
 return !validate.errors
}`
    : 'export {original as validate}\nexport const strip=value=>project(value,fields,predicates)'
  const walk = [pointer, project].map((fn) => fn.toString()).join('\n')
  return `${header}${source}\n${walk}\nconst predicates=[${tests.join(',')}],fields=${fields}\n${api}\n`
}
