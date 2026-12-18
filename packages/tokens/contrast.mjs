import assert from 'node:assert/strict'
import { read } from './resolve.mjs'

function rgb(hex) {
  const values = hex
    .slice(1)
    .match(/../g)
    .map((pair) => parseInt(pair, 16) / 255)
  const [r, g, b, alpha = 1] = values
  return { channels: [r, g, b], alpha }
}

function luminance(channels) {
  const [red, green, blue] = channels.map((v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

export function ratio(foreground, background) {
  const { channels, alpha } = rgb(foreground)
  const bg = rgb(background)
  assert.equal(
    bg.alpha,
    1,
    'TOKEN_CONTRAST contrast.json:1 use an opaque background',
  )
  const composite = channels.map(
    (v, i) => alpha * v + (1 - alpha) * bg.channels[i],
  )
  const a = luminance(composite)
  const b = luminance(bg.channels)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

const fail =
  'TOKEN_PAIRS contrast.json:1 declare text (4.5) and control (3) rules'

export function pairs(palette, config = read('contrast.json')) {
  const { text, control, surfaces } = config
  assert.deepEqual(
    Object.keys(config).sort(),
    ['control', 'surfaces', 'text'],
    fail,
  )
  assert.equal(text.minimum, 4.5, fail)
  assert.equal(control.minimum, 3, fail)
  const roles = Object.keys(palette)
  const result = []
  function add(fg, bg, minimum = text.minimum) {
    result.push({ fg, bg, minimum })
  }
  function on(fg, groups, minimum) {
    assert.ok(Array.isArray(groups) && groups.length, fail)
    for (const group of groups) {
      const fills = surfaces[group] ?? [group]
      assert.ok(Array.isArray(fills) && fills.length, fail)
      for (const bg of fills) add(fg, bg, minimum)
    }
  }
  for (const { minimum, families, on: rules } of [text, control]) {
    for (const [fg, groups] of Object.entries(rules)) on(fg, groups, minimum)
    for (const family of families) {
      const solids = roles.filter(
        (bg) =>
          bg.startsWith(family + '-') &&
          !/-(foreground|subtle|text|hover)$/.test(bg),
      )
      assert.ok(solids.length, fail)
      for (const bg of solids) add(family + '-foreground', bg, minimum)
    }
  }
  for (const role of roles) {
    if (role.endsWith('-foreground')) {
      const fill = role.replace(/-foreground$/, '')
      if (Object.hasOwn(palette, fill)) {
        add(role, fill)
        if (Object.hasOwn(palette, fill + '-hover')) add(role, fill + '-hover')
      }
    }
    if (role.endsWith('-text')) {
      add(role, role.replace(/-text$/, '-subtle'))
      if (!text.families.some((family) => role.startsWith(family + '-')))
        on(role, text.statusOn)
    }
  }
  assert.equal(
    new Set(result.map(({ fg, bg }) => fg + ' ' + bg)).size,
    result.length,
    fail,
  )
  return result
}

const restingSurfaces = { 'table-row': 'card' }

export function contrast(palette, themes, rules = pairs(palette)) {
  for (const role of Object.keys(palette).filter((r) => r.endsWith('-hover'))) {
    const name = role.replace(/-hover$/, '')
    const base = Object.hasOwn(palette, name) ? name : restingSurfaces[name]
    for (const [index, theme] of themes.entries())
      assert.ok(
        Object.hasOwn(palette, base) &&
          palette[role][index] !== palette[base][index],
        `TOKEN_HOVER contrast.json:1 ${theme} distinguish ${role} from ${base ?? name}`,
      )
  }
  return themes.flatMap((theme, index) =>
    rules.map(({ fg, bg, minimum }) => {
      const pair = fg + ' on ' + bg
      const where = 'contrast.json:1 ' + theme + ' ' + pair
      assert.ok(
        Object.hasOwn(palette, fg) && Object.hasOwn(palette, bg),
        'TOKEN_PAIRS ' + where + ' use known roles',
      )
      const actual = ratio(palette[fg][index], palette[bg][index])
      if (actual < minimum)
        throw Error(
          'TOKEN_CONTRAST ' +
            where +
            ' ' +
            actual.toFixed(4) +
            ' < ' +
            minimum +
            ' adjust the token values',
        )
      return [pair, theme, actual.toFixed(4), minimum, 'Pass']
    }),
  )
}
