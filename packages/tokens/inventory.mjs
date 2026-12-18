import assert from 'node:assert/strict'
import { map, read, resolveThemes } from './resolve.mjs'

export const themes = ['light', 'dark']
const data = resolveThemes()
const keys = [...data.light.leaves.keys()]
const used = new Set()
function value(path, type, theme = 'light') {
  assert.equal(
    data[theme].leaves.get(path)?.$type,
    type,
    'TOKEN_FORMAT ' + path + ' provide a ' + type + ' token',
  )
  used.add(path)
  return data[theme].resolved.get(path)
}
function group(prefix, fn) {
  const matches = keys.filter((key) => key.startsWith(prefix + '.'))
  assert.ok(matches.length, 'TOKEN_FORMAT missing group ' + prefix)
  return Object.fromEntries(
    matches.map((path) => {
      const key = path.slice(prefix.length + 1)
      assert.ok(
        prefix === 'primitive' || !key.includes('.'),
        'TOKEN_FORMAT ' + path + ' use a flat role name',
      )
      return [key, fn(path)]
    }),
  )
}
const dimension = (path) => value(path, 'dimension').value
const channels = (color) => color.components.map((v) => Math.round(v * 255))
function hex(color) {
  const bytes = channels(color)
  if (color.alpha !== 1) bytes.push(Math.round(color.alpha * 255))
  return '#' + bytes.map((n) => n.toString(16).padStart(2, '0')).join('')
}
export const primitives = group('primitive', (path) =>
  hex(value(path, 'color')),
)
export const semantic = group('semantic.color', (path) => path)
export const component = group('component.color', (path) => path)
assert.ok(
  Object.keys(component).every((key) => !Object.hasOwn(semantic, key)),
  'TOKEN_FORMAT duplicate color',
)
const paths = { ...semantic, ...component }
export const colorReference = Object.fromEntries(
  themes.map((theme) => [
    theme,
    map(paths, (path) => {
      const alias = data[theme].leaves.get(path).$value
      assert.equal(
        typeof alias,
        'string',
        'TOKEN_FORMAT ' + path + ' reference a color token',
      )
      return { alias, value: hex(value(path, 'color', theme)) }
    }),
  ]),
)
const palette = map(paths, (_, name) =>
  themes.map((theme) => colorReference[theme][name].value),
)

function renderShadow({ offsetX, offsetY, blur, spread, color }) {
  const lengths = [offsetX, offsetY, blur]
  if (spread.value) lengths.push(spread)
  const fill =
    color.alpha === 1
      ? hex(color)
      : 'rgb(' + channels(color).join(' ') + ' / ' + color.alpha + ')'
  return [...lengths.map((x) => (x.value ? x.value + 'px' : '0')), fill].join(
    ' ',
  )
}
function family(name) {
  return name.includes(' ') || name === 'SFMono-Regular'
    ? JSON.stringify(name)
    : name
}
const text = Object.fromEntries(
  [
    ...new Set(
      keys
        .filter((k) => k.startsWith('semantic.text.'))
        .map((k) => k.split('.')[2]),
    ),
  ].map((name) => {
    const prefix = 'semantic.text.' + name
    return [
      name,
      {
        size: dimension(prefix + '.size'),
        lineHeight: dimension(prefix + '.line-height'),
        weight: value(prefix + '.weight', 'fontWeight'),
      },
    ]
  }),
)
const shell = group('component.shell', (path) =>
  path.endsWith('-fraction')
    ? value(path, 'number') * 100 + '%'
    : dimension(path),
)
const { spacing } = read('tokens.json')
assert.ok(
  Array.isArray(spacing) &&
    spacing.length &&
    spacing.every(
      (n) => Number.isFinite(n) && n > 0 && Number.isSafeInteger(n * 2),
    ),
  'TOKEN_FORMAT tokens.json:1 list positive gap steps',
)

export const inventory = {
  palette,
  text,
  spacingPx: dimension('semantic.spacing'),
  breakpoint: group('semantic.breakpoint', dimension),
  container: group('semantic.container', dimension),
  layoutClasses: spacing.map((n) => 'gap-' + n),
  font: group('semantic.font', (path) =>
    value(path, 'fontFamily').map(family).join(', '),
  ),
  weight: group('semantic.weight', (path) => value(path, 'fontWeight')),
  radius: {
    ...group('semantic.radius', dimension),
    'type-sm': dimension('component.type-sm-radius'),
  },
  shadow: group('semantic.shadow', (path) =>
    themes.map((theme) => {
      if (
        theme === 'dark' &&
        ['semantic.shadow.floating', 'semantic.shadow.overlay'].includes(path)
      ) {
        assert.equal(
          data.dark.leaves.get(path).$value[1]?.color,
          '{semantic.color.border}',
          'TOKEN_FORMAT semantic.dark.tokens.json:1 reference the border color on ' +
            path,
        )
      }
      return value(path, 'shadow', theme).map(renderShadow).join(', ')
    }),
  ),
  duration: group('semantic.duration', (path) => value(path, 'duration').value),
  ease: group(
    'semantic.ease',
    (path) => 'cubic-bezier(' + value(path, 'cubicBezier').join(', ') + ')',
  ),
  animation: group(
    'semantic.animation',
    (path) => value(path, 'duration').value,
  ),
  layer: group('semantic.layer', (path) => value(path, 'number')),
  control: group('component.control', dimension),
  rows: group('component.rows', dimension),
  tableHeader: dimension('component.table-header'),
  shell,
}
assert.deepEqual(
  keys.filter((k) => !used.has(k)),
  [],
  'TOKEN_FORMAT unexpected token paths',
)
