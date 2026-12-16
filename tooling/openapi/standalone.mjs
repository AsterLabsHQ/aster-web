import standalone from 'ajv/dist/standalone/index.js'
import { children, fail, pointer, validator } from './schema.mjs'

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
function plan(node) {
  const fields = []
  if (typeof node === 'boolean') return fields
  const { properties, patternProperties: patterns } = node
  const closed =
    node.additionalProperties === false || node.unevaluatedProperties === false
  if (properties || patterns || closed) fields.push(['object'])
  for (const { keyword: k, key, schema } of children(node)) {
    const field = (filter) => fields.push([k, filter, plan(schema)])
    if (/^(allOf|anyOf|oneOf|if|then|else|dependentSchemas|not)$/.test(k))
      fields.push(...plan(schema))
    else if (k === 'additionalProperties' && typeof schema === 'object')
      field([Object.keys(properties ?? {}), Object.keys(patterns ?? {})])
    else if (k === 'items') field(node.prefixItems?.length ?? 0)
    else if (/^(properties|patternProperties|prefixItems|contains)$/.test(k))
      field(key)
  }
  return fields
}

// With a request path, return the first undeclared pointer instead of copying.
function project(value, fields, path) {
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
        return k === 'contains' || (k === 'items' && Number(key) >= name)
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
    const next = project(
      child,
      matches.flatMap(([, , nested]) => nested),
      read ? undefined : path + pointer(key),
    )
    if (read) output.push([key, next])
    else if (next !== undefined) return next
  }
  if (read) return array ? output.map(([, v]) => v) : Object.fromEntries(output)
}

export function moduleSource(schema, request = false) {
  const fields = JSON.stringify(plan(schema))
  const ajv = validator({
    code: { source: true, esm: true },
    ownProperties: true,
    allErrors: true,
  })
  const imports = new Set()
  ajv.addSchema(schema, 'root')
  const source = standalone(ajv, { original: 'root' }).replace(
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
 const instancePath=project(value,fields,'')
 validate.errors=instancePath===undefined ? null : [{keyword:'undeclared',instancePath}]
 return !validate.errors
}`
    : 'export {original as validate}\nexport const strip=value=>project(value,fields)'
  const walk = [pointer, project].map((fn) => fn.toString()).join('\n')
  return `${header}${source}\n${walk}\nconst fields=${fields}\n${api}\n`
}
