import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

export const read = (file) =>
  JSON.parse(readFileSync(new URL('./src/' + file, import.meta.url), 'utf8'))
export const map = (obj, fn) =>
  Object.fromEntries(
    Object.entries(obj).map(([key, value]) => [key, fn(value, key)]),
  )

// Aster uses a closed DTCG profile. Each leaf has an explicit type and
// values use px, ms, sRGB and whole-token aliases (also inside shadows).
function shape(obj, keys) {
  return (
    obj !== null &&
    typeof obj === 'object' &&
    !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length &&
    keys.every((k) => Object.hasOwn(obj, k))
  )
}
const fraction = (n) => Number.isFinite(n) && n >= 0 && n <= 1
const measure = (unit) => (v) =>
  shape(v, ['value', 'unit']) && v.unit === unit && Number.isFinite(v.value)
const shadowFields = ['color', 'offsetX', 'offsetY', 'blur', 'spread']
const validators = {
  dimension: measure('px'),
  duration: measure('ms'),
  number: Number.isFinite,
  fontWeight: (n) => Number.isInteger(n) && n >= 1 && n <= 1000,
  fontFamily: (v) =>
    Array.isArray(v) &&
    v.length &&
    v.every((n) => typeof n === 'string' && /^[\w-]+(?: [\w-]+)*$/.test(n)),
  cubicBezier: (v) =>
    Array.isArray(v) &&
    v.length === 4 &&
    v.every(Number.isFinite) &&
    fraction(v[0]) &&
    fraction(v[2]),
  color: (v) =>
    shape(v, ['components', 'colorSpace', 'alpha']) &&
    v.colorSpace === 'srgb' &&
    Array.isArray(v.components) &&
    v.components.length === 3 &&
    v.components.every(fraction) &&
    fraction(v.alpha),
  shadow: (v) =>
    Array.isArray(v) &&
    v.length &&
    v.every(
      (s) =>
        shape(s, shadowFields) &&
        s.blur?.value >= 0 &&
        validators.color(s.color) &&
        ['offsetX', 'offsetY', 'blur', 'spread'].every((k) =>
          validators.dimension(s[k]),
        ),
    ),
}

export function resolveTokens(sources) {
  const leaves = new Map()
  function load(node, path, file) {
    const fail =
      'TOKEN_FORMAT ' +
      file +
      ':1 ' +
      path +
      ' use a typed token or a nonempty group'
    assert.ok(
      node &&
        typeof node === 'object' &&
        !Array.isArray(node) &&
        Object.keys(node).length,
      fail,
    )
    if (Object.hasOwn(node, '$value')) {
      assert.ok(
        path &&
          shape(node, ['$type', '$value']) &&
          typeof node.$type === 'string' &&
          Object.hasOwn(validators, node.$type),
        fail,
      )
      leaves.set(path, { ...node, file })
      return
    }
    for (const [name, child] of Object.entries(node)) {
      assert.match(name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, fail)
      load(child, path ? path + '.' + name : name, file)
    }
  }
  for (const [file, source] of sources) load(source, '', file)
  const active = new Set()
  const resolved = new Map()
  function resolve(path) {
    if (resolved.has(path)) return resolved.get(path)
    const { $type, $value, file } = leaves.get(path)
    const where = file + ':1 ' + path
    assert.ok(
      !active.has(path),
      'TOKEN_CYCLE ' + where + ' break the reference cycle',
    )
    active.add(path)
    function expand(v, type) {
      if (typeof v === 'string') {
        const key = /^\{([^{}]+)\}$/.exec(v)?.[1]
        assert.ok(
          leaves.has(key),
          'TOKEN_REFERENCE ' + where + ' use a known reference instead of ' + v,
        )
        assert.equal(
          leaves.get(key).$type,
          type,
          'TOKEN_FORMAT ' + where + ' reference a ' + type,
        )
        const target = resolve(key)
        const tiers = ['primitive', 'semantic', 'component']
        const tier = tiers.indexOf(path.split('.')[0])
        if (tier >= 0)
          assert.ok(
            tiers.indexOf(key.split('.')[0]) <= tier,
            'TOKEN_REFERENCE ' + where + ' reference the same or a lower tier',
          )
        return target
      }
      if (type === 'shadow' && Array.isArray(v))
        return v.map((s) => {
          assert.ok(
            shape(s, shadowFields),
            'TOKEN_FORMAT ' +
              where +
              ' provide a shadow with four dimensions and a color',
          )
          return map(s, (field, name) =>
            expand(field, name === 'color' ? 'color' : 'dimension'),
          )
        })
      return v
    }
    const value = expand($value, $type)
    assert.ok(
      validators[$type](value),
      'TOKEN_FORMAT ' + where + ' supply a valid ' + $type,
    )
    active.delete(path)
    resolved.set(path, value)
    return value
  }
  for (const key of leaves.keys()) resolve(key)
  return { leaves, resolved }
}

// One ordered base set followed by the two contexts of the theme modifier.
export function resolveThemes(
  resolver = read('theme.resolver.json'),
  source = read,
) {
  const fail =
    'TOKEN_RESOLVER theme.resolver.json:1 provide the base set then the light and dark theme modifier'
  assert.ok(
    shape(resolver, ['version', 'resolutionOrder']) &&
      Array.isArray(resolver.resolutionOrder),
    fail,
  )
  const { version, resolutionOrder } = resolver
  const [base, theme] = resolutionOrder
  assert.ok(
    version === '2025.10' &&
      resolutionOrder.length === 2 &&
      shape(base, ['type', 'name', 'sources']) &&
      shape(theme, ['type', 'name', 'contexts', 'default']) &&
      base.type === 'set' &&
      base.name === 'base' &&
      Array.isArray(base.sources) &&
      base.sources.length === 3 &&
      theme.name === 'theme' &&
      theme.type === 'modifier' &&
      theme.default === 'light' &&
      shape(theme.contexts, ['light', 'dark']),
    fail,
  )
  const result = map(theme.contexts, (context, name) => {
    assert.ok(Array.isArray(context), fail)
    const files = [...base.sources, ...context].map((ref) => {
      assert.ok(shape(ref, ['$ref']), fail)
      return ref.$ref
    })
    assert.deepEqual(
      files,
      [
        'primitive.tokens.json',
        'semantic.tokens.json',
        'component.tokens.json',
        'semantic.' + name + '.tokens.json',
        'component.' + name + '.tokens.json',
      ],
      fail,
    )
    return resolveTokens(
      files.map((file) => {
        const document = source(file)
        const [tier, scope] = file.split('.')
        const where = 'TOKEN_RESOLVER ' + file + ':1 '
        assert.ok(
          shape(document, [tier]),
          where + ' group tokens by their tier',
        )
        if (scope === name) {
          const groups = tier === 'semantic' ? ['color', 'shadow'] : ['color']
          assert.ok(
            shape(document[tier], groups),
            where + ' include only themed groups ' + groups.join(', '),
          )
        } else {
          assert.ok(
            !Object.hasOwn(document[tier], 'color') &&
              !Object.hasOwn(document[tier], 'shadow'),
            where + ' put themed groups in the theme modifier',
          )
        }
        return [file, document]
      }),
    )
  })
  const schema = ({ leaves }) =>
    new Map([...leaves].map(([k, v]) => [k, v.$type]))
  assert.deepEqual(
    schema(result.light),
    schema(result.dark),
    'TOKEN_RESOLVER theme.resolver.json:1 match theme keys and types',
  )
  return result
}
