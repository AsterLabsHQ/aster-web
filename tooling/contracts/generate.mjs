// node generate.mjs                       writes the types of the snapshot
// node generate.mjs --check               fails when the types do not match the snapshot
// node generate.mjs --from <openapi.yaml> takes a new snapshot of the listed operations
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import openapi, { astToString } from 'openapi-typescript'
import { format } from 'prettier'
import ts from 'typescript'
import { parse } from 'yaml'

const base = new URL('../../packages/transport/', import.meta.url)
const read = (file) => readFileSync(new URL(file, base), 'utf8')
const write = (file, text) => {
  writeFileSync(new URL(file, base), text)
}
const snapshotFile = 'contract/openapi.json'
const typesFile = 'src/contract.ts'
const methods = ['get', 'post', 'put', 'patch', 'delete']

// Keeps the listed operations and every component that they reach.
function select(contract, ids) {
  const paths = {}
  const missing = new Set(ids)
  assert(missing.size > 0 && missing.size === ids.length, 'CONTRACT_OPERATION')
  for (const [path, item] of Object.entries(contract.paths))
    for (const method of methods) {
      if (!missing.delete(item[method]?.operationId)) continue
      paths[path] ??= item.parameters ? { parameters: item.parameters } : {}
      paths[path][method] = item[method]
    }
  assert.deepEqual([...missing], [], 'CONTRACT_OPERATION')
  const components = {}
  function follow(value) {
    if (value === null || typeof value !== 'object') return
    if (typeof value.$ref === 'string') {
      const [root, area, kind, name] = value.$ref.split('/')
      assert(root === '#' && area === 'components', value.$ref)
      const found = contract.components[kind]?.[name]
      assert(found, 'CONTRACT_REFERENCE ' + value.$ref)
      components[kind] ??= {}
      if (!Object.hasOwn(components[kind], name)) {
        components[kind][name] = found
        follow(found)
      }
    }
    for (const child of Object.values(value)) follow(child)
  }
  follow(paths)
  const { title, version } = contract.info
  return {
    openapi: contract.openapi,
    info: { title, version },
    paths,
    components,
  }
}

const groups = ['oneOf', 'anyOf', 'allOf']
const shape = [
  'type',
  'properties',
  'additionalProperties',
  'items',
  'enum',
  'const',
]

// Rules between fields, such as "a formula needs an expression", are no types.
// The generator would write them as `unknown`, or as one more kind of object.
function withoutConditions(document) {
  const { schemas } = document.components
  const isCondition = (schema) =>
    schema === null || typeof schema !== 'object'
      ? true
      : schema.$ref
        ? isCondition(schemas[schema.$ref.split('/').at(-1)])
        : !shape.some((key) => key !== 'properties' && key in schema) &&
          Object.values(schema.properties ?? {}).every(isCondition) &&
          groups.every((key) => (schema[key] ?? []).every(isCondition))
  // It says more about fields that the object already has.
  const narrows = (branch, { properties }) =>
    properties !== undefined &&
    branch.properties !== undefined &&
    Object.keys(branch.properties).every((name) =>
      Object.hasOwn(properties, name),
    ) &&
    isCondition({ ...branch, properties: undefined })
  function schema(value) {
    if (value === null || typeof value !== 'object') return value
    const own = shape.some((key) => key in value)
    const result = {}
    for (const [key, part] of Object.entries(value)) {
      if (['if', 'then', 'else', 'not'].includes(key)) continue
      if (key === 'properties')
        result[key] = Object.fromEntries(
          Object.entries(part).map(([name, field]) => [name, schema(field)]),
        )
      else if (key === 'items' || key === 'additionalProperties')
        result[key] = schema(part)
      else if (groups.includes(key)) {
        const typed = part.filter(
          (branch) => !isCondition(branch) && !narrows(branch, value),
        )
        if (typed.length || !(own || key === 'allOf'))
          result[key] = (typed.length ? typed : part).map(schema)
      } else result[key] = part
    }
    return result
  }
  // Everywhere else in the document, a schema stands under the key `schema`.
  function walk(value) {
    if (Array.isArray(value)) return value.map(walk)
    if (value === null || typeof value !== 'object') return value
    return Object.fromEntries(
      Object.entries(value).map(([key, part]) => [
        key,
        key === 'schema' ? schema(part) : walk(part),
      ]),
    )
  }
  const { schemas: named, ...components } = document.components
  return {
    ...walk({ ...document, components }),
    components: {
      ...walk(components),
      schemas: Object.fromEntries(
        Object.entries(named).map(([name, value]) => [name, schema(value)]),
      ),
    },
  }
}

// Writes `{ [key: string]: X }` as a record.
function records(node) {
  return ts.transform(node, [
    (context) =>
      function visit(part) {
        const type = ts.visitEachChild(part, visit, context)
        if (!ts.isTypeLiteralNode(type) || type.members.length !== 1)
          return type
        const [member] = type.members
        return ts.isIndexSignatureDeclaration(member)
          ? ts.factory.createTypeReferenceNode('Record', [
              member.parameters[0].type,
              member.type,
            ])
          : type
      },
  ]).transformed[0]
}

async function types(snapshot) {
  const nodes = await openapi(withoutConditions(snapshot), {
    alphabetize: true,
  })
  const source = astToString(
    nodes
      .filter(({ name }) => ['components', 'operations'].includes(name.text))
      .map(records),
  )
  return format('// Generated by tooling/contracts/generate.mjs\n' + source, {
    parser: 'typescript',
    singleQuote: true,
    semi: false,
  })
}
function compare(expected, actual) {
  assert(
    expected === actual,
    'CONTRACT_DRIFT packages/transport/src/contract.ts:1 regenerate with node tooling/contracts/generate.mjs',
  )
}

const [mode, source] = process.argv.slice(2)
const ids = JSON.parse(read('contract/operations.json'))
if (mode === '--from') {
  const contract = parse(readFileSync(source, 'utf8'))
  write(
    snapshotFile,
    await format(JSON.stringify(select(contract, ids)), { parser: 'json' }),
  )
}
const snapshot = JSON.parse(read(snapshotFile))
// The snapshot holds the listed operations and nothing else.
assert.deepEqual(select(snapshot, ids), snapshot, 'CONTRACT_SNAPSHOT')
const text = await types(snapshot)
if (mode === '--check') {
  compare(text, read(typesFile))
  assert.throws(() => {
    compare(text, text + ' ')
  }, /CONTRACT_DRIFT/)
  assert.throws(
    () => select(snapshot, [...ids, 'unknown']),
    /CONTRACT_OPERATION/,
  )
} else write(typesFile, text)
console.log(ids.length + ' operations of the public API match their types')
