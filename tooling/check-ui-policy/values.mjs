import { json, read } from '../deps/source.mjs'

const suffixes = {
  width: ['w', 'min-w'],
  height: ['h'],
  x: ['translate-x'],
  y: ['translate-y'],
  start: ['start'],
}
export const geometry = new Map([
  ['--row-h', ['size', 'h', 'min-h']],
  ['--transform-origin', ['origin']],
  ['--available-width', ['max-w']],
  ['--available-height', ['max-h']],
  ...json('tooling/check-ui-policy/geometry.json').map(({ variable }) => [
    variable,
    suffixes[variable.split('-').at(-1)],
  ]),
])
const { layer, duration } = json('packages/tokens/inventory.json')
const generated = new Set(
  Array.from(
    read('packages/tokens/src/theme.css').matchAll(
      /(?:^|[;{])\s*(--[\w-]+)\s*:/gm,
    ),
    ([, name]) => name,
  ),
)
const declarations = new Map([
  ['z-index', ['UI-Z-INDEX', 'z-index', layer]],
  ['transition-duration', ['UI-DURATION', 'transition-duration', duration]],
  ['animation-duration', ['UI-DURATION', 'transition-duration', duration]],
])

export function declarationRule(prop, value) {
  if (prop.startsWith('--aster-') || generated.has(prop)) return 'UI-SCALE'
  const name = prop.toLowerCase()
  if (name === 'animation' || name === 'transition') {
    // A custom property can inject either time slot, including a delay.
    const parts = value
      .replace(/var\(\s*(--[\w-]+)\s*\)/g, 'var($1)')
      .split(/[,\s]+/)
    for (const part of parts) {
      if (!part || /^-?[a-z_][\w-]*$/i.test(part)) continue
      if (name === 'animation' && /^(?:\d*\.)?\d+$/.test(part)) continue
      const ref =
        /^var\((--aster-(transition-duration|ease|animate)-[\w-]+)\)$/.exec(
          part,
        )
      if (
        !ref ||
        !generated.has(ref[1]) ||
        (ref[2] === 'animate' && name !== 'animation')
      )
        return 'UI-DURATION'
    }
  }
  const rule = declarations.get(name)
  if (!rule) return
  const [id, scale, steps] = rule
  const allowed = Object.keys(steps).map(
    (step) => 'var(--aster-' + scale + '-' + step + ')',
  )
  if (value.split(',').some((v) => !allowed.includes(v.replace(/\s+/g, ''))))
    return id
}

export const remedies = {
  'UI-ARBITRARY': 'Use a design utility or a registered geometry variable',
  'UI-SCALE': 'Define generated scale variables only in the token stylesheet',
  'UI-Z-INDEX': 'Use a named layer such as z-dialog',
  'UI-DURATION': 'Use duration-fast, duration-base or duration-slow',
  'UI-ROUND-ACTION': 'Use rounded-sm on buttons and links',
  'UI-COLOR': 'Choose a semantic color role from @aster/tokens',
}

export function actionAttribute(tag, name, value) {
  if (name === 'role') return /^(button|link)$/i.test(value)
  return (
    tag === 'input' && name === 'type' && /^(button|submit|reset)$/i.test(value)
  )
}

// Mirror inline start and end for RTL before combining with physical corners.
const logical = {
  ss: ['tl', 'tr'],
  se: ['tr', 'tl'],
  es: ['bl', 'br'],
  ee: ['br', 'bl'],
}
const edges = {
  t: ['tl', 'tr'],
  b: ['bl', 'br'],
  l: ['tl', 'bl'],
  r: ['tr', 'br'],
  s: ['ss', 'es'],
  e: ['se', 'ee'],
}
export function utilityRule(token, rounded) {
  if (token.includes('[') || token.includes('-(')) {
    const normalized = token.replace(/-\((--[\w-]+)\)(!?)$/, '-[var($1)]$2')
    const match = /^(?:[\w./-]+:)*!?([\w-]+)-\[var\((--[\w-]+)\)\]!?$/.exec(
      normalized,
    )
    if (!match || !geometry.get(match[2])?.includes(match[1]))
      return 'UI-ARBITRARY'
  }
  const parts = token.split(':')
  const name = parts.pop().replace(/^!|!$/g, '')
  if (/^-?z-\d/.test(name)) return 'UI-Z-INDEX'
  if (/^-?duration-\d/.test(name)) return 'UI-DURATION'
  if (!rounded) return
  if (name === 'rounded-full') return 'UI-ROUND-ACTION'
  const side = /^rounded-([tblrse]{1,2})-full$/.exec(name)?.[1]
  if (!side) return
  const corners =
    edges[side] ?? (logical[side] || /^(t|b)(l|r)$/.test(side) ? [side] : [])
  rounded.push([parts.sort().join(':'), corners])
  for (const state of new Set(rounded.map(([s]) => s))) {
    const covered = rounded.flatMap(([s, list]) =>
      !s || s === state ? list : [],
    )
    for (const dir of [0, 1])
      if (new Set(covered.map((c) => logical[c]?.[dir] ?? c)).size === 4)
        return 'UI-ROUND-ACTION'
  }
}

// CSS named colors exclude the special keywords currentColor and transparent.
const named = new Set(
  (
    'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood ' +
    'cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan ' +
    'darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue ' +
    'firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
    'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen ' +
    'magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin ' +
    'navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple ' +
    'rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue ' +
    'tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
  ).split(' '),
)

export function rawColor(value, paint = true) {
  value = value.replace(/url\([^)]*\)/gi, '')
  return (
    /(?:^|[^\w-])(?:rgba?|hsla?|(?:ok)?l(?:ab|ch)|hwb|color)\s*\(/i.test(
      value,
    ) ||
    (paint &&
      (/#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b/i.test(value) ||
        value
          .toLowerCase()
          .split(/[^\w-]+/)
          .some((word) => named.has(word))))
  )
}
