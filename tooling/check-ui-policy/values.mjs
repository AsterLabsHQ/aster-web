import { json, read } from '../deps/source.mjs'

const suffixes = {
  width: ['w', 'min-w'],
  height: ['h'],
  x: ['translate-x'],
  y: ['translate-y'],
  start: ['start'],
}
const activeTabGeometry = new Map([
  ['--active-tab-left', ['translate-x']],
  ['--active-tab-width', ['w']],
  ['--active-tab-top', ['translate-y']],
  ['--active-tab-height', ['h']],
])
export const geometry = new Map([
  ['--row-h', ['size', 'h', 'min-h']],
  ['--transform-origin', ['origin']],
  ['--anchor-width', ['min-w', 'w']],
  ['--available-width', ['max-w']],
  ['--available-height', ['max-h']],
  ...activeTabGeometry,
  ...json('tooling/check-ui-policy/geometry.json').map(({ variable }) => [
    variable,
    suffixes[variable.split('-').at(-1)],
  ]),
])
const registeredTransitions = new Set(['opacity,scale', 'translate,width'])
const allowedTransitions = new Set([
  'transition-none',
  'transition-colors',
  'transition-opacity',
  'transition-transform',
])
const fadeTransitions = new Set([
  'transition-opacity',
  'transition-[opacity,scale]',
])

function isRegisteredTransitionList(name) {
  const match = /^transition-\[([a-z-]+(?:,[a-z-]+)*)\]$/.exec(name)
  return Boolean(match && registeredTransitions.has(match[1]))
}

function isMotionUtility(name) {
  return (
    name === 'transition' ||
    name.startsWith('transition-') ||
    name.startsWith('animate-')
  )
}

const { layer, duration, delay } = json('packages/tokens/inventory.json')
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
  ['transition-delay', ['UI-DURATION', 'transition-delay', delay]],
  ['animation-duration', ['UI-DURATION', 'transition-duration', duration]],
])

export function declarationRule(prop, value) {
  if (prop.startsWith('--aster-') || generated.has(prop)) return 'UI-SCALE'
  const name = prop.toLowerCase()
  if (
    (name === 'transition-property' || name === 'transition') &&
    /(?:^|[\s,])all(?:$|[\s,])/.test(value.toLowerCase())
  )
    return 'UI-TRANSITION'
  if (name === 'animation' || name === 'transition') {
    // A custom property can inject either time slot, including a delay.
    const parts = value
      .replace(/var\(\s*(--[\w-]+)\s*\)/g, 'var($1)')
      .split(/[,\s]+/)
    for (const part of parts) {
      if (!part || /^-?[a-z_][\w-]*$/i.test(part)) continue
      if (name === 'animation' && /^(?:\d*\.)?\d+$/.test(part)) continue
      const ref =
        /^var\((--aster-(transition-duration|transition-delay|ease|animate)-[\w-]+)\)$/.exec(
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
  'UI-DURATION':
    'Use duration-fast, duration-base, duration-slow or delay-intent',
  'UI-TRANSITION':
    'Name the transitioned properties: transition-colors, transition-opacity, transition-transform or a registered transition-[...] list',
  'UI-REDUCED-MOTION':
    'Guard transition-* and animate-* with motion-safe: or pair with motion-reduce:transition-none / motion-reduce:animate-none (or motion-reduce:transition-opacity for fades)',
  'UI-DATA-SURFACE':
    'Keep virtualized data-surface parts free of transition-* and animate-* utilities',
  'UI-ROUND-ACTION': 'Use rounded-sm on buttons and links',
  'UI-FOCUS':
    'Keep the focus outline on the control unless the grid editor cell draws it',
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
export function utilityRule(token, rounded, context) {
  const parts = token.split(':')
  const name = parts.pop().replace(/^!|!$/g, '')
  if (name === 'outline-none' && !context?.sharedFocus) return 'UI-FOCUS'
  if (name.startsWith('transition-[')) {
    if (!isRegisteredTransitionList(name)) return 'UI-TRANSITION'
  } else if (token.includes('[') || token.includes('-(')) {
    const normalized = token.replace(/-\((--[\w-]+)\)(!?)$/, '-[var($1)]$2')
    const match = /^(?:[\w./-]+:)*!?([\w-]+)-\[var\((--[\w-]+)\)\]!?$/.exec(
      normalized,
    )
    if (!match || !geometry.get(match[2])?.includes(match[1]))
      return 'UI-ARBITRARY'
    if (match[2] === '--anchor-width' && context?.anchor !== match[1])
      return 'UI-ARBITRARY'
    if (
      activeTabGeometry.has(match[2]) &&
      !(context?.file === 'packages/ui/src/tabs.tsx' && context?.tabsIndicator)
    )
      return 'UI-ARBITRARY'
  }
  if (
    name === 'transition' ||
    (name.startsWith('transition-') &&
      !allowedTransitions.has(name) &&
      !isRegisteredTransitionList(name))
  )
    return 'UI-TRANSITION'
  if (/^-?z-\d/.test(name)) return 'UI-Z-INDEX'
  if (/^-?(?:duration|delay)-\d/.test(name)) return 'UI-DURATION'
  if (context?.dataSurfaceBan && isMotionUtility(name)) return 'UI-DATA-SURFACE'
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

function splitUtility(token) {
  const parts = token.split(':')
  const base = parts.pop().replace(/^!|!$/g, '')
  const scopeKey = parts
    .filter((v) => v !== 'motion-safe' && v !== 'motion-reduce')
    .sort()
    .join(':')
  return {
    base,
    motionSafe: parts.includes('motion-safe'),
    motionReduce: parts.includes('motion-reduce'),
    scopeKey,
  }
}

export function reducedMotionRule(tokens) {
  const parsed = tokens.map(splitUtility)
  for (const item of parsed) {
    const isTransition =
      item.base.startsWith('transition-') && item.base !== 'transition-none'
    const isAnimation =
      item.base.startsWith('animate-') && item.base !== 'animate-none'
    if (!isTransition && !isAnimation) continue
    if (item.motionSafe && !item.motionReduce) continue
    if (item.motionReduce) {
      if (isTransition && item.base === 'transition-opacity') continue
      return 'UI-REDUCED-MOTION'
    }
    if (isTransition) {
      const paired = parsed.some(
        (other) =>
          other.motionReduce &&
          !other.motionSafe &&
          other.scopeKey === item.scopeKey &&
          (other.base === 'transition-none' ||
            (other.base === 'transition-opacity' &&
              fadeTransitions.has(item.base))),
      )
      if (!paired) return 'UI-REDUCED-MOTION'
    }
    if (isAnimation) {
      const paired = parsed.some(
        (other) =>
          other.motionReduce &&
          !other.motionSafe &&
          other.scopeKey === item.scopeKey &&
          other.base === 'animate-none',
      )
      if (!paired) return 'UI-REDUCED-MOTION'
    }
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
