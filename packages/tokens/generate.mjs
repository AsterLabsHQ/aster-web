import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { format } from 'prettier'
import {
  themes,
  inventory,
  colorReference,
  primitives,
  semantic,
  component,
} from './inventory.mjs'
import { contrast } from './contrast.mjs'
import { fixtures } from './fixtures.mjs'

const {
  palette,
  text,
  radius,
  font,
  weight,
  shadow,
  duration,
  delay,
  layer,
  ease,
  animation,
  form,
  control,
  rows,
  layoutClasses,
  spacingPx,
  breakpoint,
  container,
  tableHeader,
  timelineHeader,
  timelineGroup,
  timelinePaneMin,
  timelineStripMin,
  timelineLoad,
  timelineBar,
  timelineBarGap,
  timelineLanePad,
  shell,
} = inventory
const colors = Object.keys(palette)
const results = contrast(palette, themes)
const rem = (px) => {
  assert.ok(
    Number.isFinite(px) && px > 0,
    'TOKEN_FORMAT supply a positive finite dimension',
  )
  return String(px / 16) + 'rem'
}
const cssLength = (size) => (typeof size === 'number' ? rem(size) : size)
const animationSpecs = {
  spin: (ms) => `aster-spin ${String(ms)}ms linear infinite`,
  pulse: (ms) => `aster-pulse ${String(ms)}ms ease-in-out infinite`,
}
function renderAnimation(name, ms) {
  assert.ok(
    Object.hasOwn(animationSpecs, name),
    'TOKEN_FORMAT unknown animation token ' + name,
  )
  return animationSpecs[name](ms)
}

function stylesheet() {
  const reset = [
    'color',
    'text',
    'font',
    'font-weight',
    'radius',
    'shadow',
    'inset-shadow',
    'drop-shadow',
    'text-shadow',
    'ease',
    'blur',
    'tracking',
    'leading',
    'animate',
    'perspective',
    'aspect',
    'breakpoint',
    'container',
    'max-width',
    'default',
  ]
  const inline = []
  const root = []
  function alias(name, variable) {
    inline.push(`  --${name}: var(--${variable});`)
  }
  function define(name, key, value) {
    alias(name, 'aster-' + key)
    root.push(`  --aster-${key}: ${value};`)
  }
  for (const color of colors) alias('color-' + color, color)
  for (const name of Object.keys(shadow))
    alias('shadow-' + name, 'elevation-' + name)
  for (const [name, step] of Object.entries(text)) {
    define('text-' + name, 'text-' + name, rem(step.size))
    define(
      'text-' + name + '--line-height',
      'line-' + name,
      rem(step.lineHeight),
    )
    define('text-' + name + '--font-weight', 'weight-' + name, step.weight)
  }
  function defineGroup(group, prefix, render = (v) => String(v)) {
    for (const [name, v] of Object.entries(group)) {
      const key = prefix + name
      define(key, group === font ? name : key, render(v, name))
    }
  }
  defineGroup(font, 'font-')
  defineGroup(weight, 'font-weight-')
  defineGroup(radius, 'radius-', rem)
  defineGroup(duration, 'transition-duration-', (ms) => String(ms) + 'ms')
  defineGroup(delay, 'transition-delay-', (ms) => String(ms) + 'ms')
  defineGroup(ease, 'ease-')
  defineGroup(animation, 'animate-', (ms, name) => renderAnimation(name, ms))
  defineGroup(layer, 'z-index-')
  defineGroup(form, 'spacing-', rem)
  defineGroup(control, 'spacing-control-', rem)
  // Tailwind needs concrete lengths to order responsive variants at build time.
  function scale(namespace, values) {
    return Object.entries(values)
      .map(([name, px]) => `  --${namespace}-${name}: ${rem(px)};`)
      .join('\n')
  }
  function scope(theme, index) {
    return `[data-theme="${theme}"] {
  color-scheme: ${theme};
${colors.map((name) => `  --${name}: ${palette[name][index]};`).join('\n')}
${Object.entries(shadow)
  .map(([name, values]) => `  --elevation-${name}: ${values[index]};`)
  .join('\n')}
}`
  }
  return `/* Generated from generate.mjs */
@theme {
${reset.map((ns) => '  --' + ns + '-*: initial;').join('\n')}
  --spacing: ${rem(spacingPx)};
${scale('breakpoint', breakpoint)}
${scale('container', container)}
  --default-font-family: var(--aster-sans);
  --default-mono-font-family: var(--aster-mono);
  --default-transition-duration: var(--aster-transition-duration-base);
  --default-transition-timing-function: var(--aster-ease-enter);
}
@theme inline {
${inline.join('\n')}
}
:root {
${root.join('\n')}
  --table-header-h: ${rem(tableHeader)};
  --timeline-header-h: ${rem(timelineHeader)};
  --timeline-group-h: ${rem(timelineGroup)};
  --timeline-pane-min: ${rem(timelinePaneMin)};
  --timeline-strip-min: ${rem(timelineStripMin)};
  --timeline-load-h: ${rem(timelineLoad)};
${Object.entries(shell)
  .map(([name, v]) => `  --shell-${name}: ${cssLength(v)};`)
  .join('\n')}
}
:root,
${themes.map(scope).join('\n')}
${Object.entries(rows)
  .map(
    ([name, h]) =>
      `[data-density="${name}"] { --row-h: ${rem(h)}; --timeline-bar-h: ${rem(timelineBar[name])}; --timeline-bar-gap: ${rem(timelineBarGap[name])}; --timeline-lane-pad: ${rem(timelineLanePad[name])}; }`,
  )
  .join('\n')}
@keyframes aster-spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes aster-pulse {
  50% {
    opacity: 0.5;
  }
}
`
}
function typescript() {
  /** @type {[string, string, (string | number)[]][]} */
  const items = [
    ['colors', 'Color', colors],
    [
      'optionHues',
      'OptionHue',
      colors
        .filter((n) => /^option-[a-z]+$/.test(n) && n !== 'option-foreground')
        .map((n) => n.slice(7)),
    ],
    [
      'avatarTints',
      'AvatarTint',
      colors
        .filter((n) => /^avatar-\d+$/.test(n))
        .map((n) => Number(n.slice(7))),
    ],
    [
      'workItemTypes',
      'WorkItemType',
      colors
        .filter((n) => n.startsWith('type-') && n !== 'type-foreground')
        .map((n) => n.slice(5)),
    ],
    ['textStyles', 'TextStyle', Object.keys(text)],
    ['controlSizes', 'ControlSize', Object.keys(control)],
    ['densities', 'Density', Object.keys(rows)],
    ['themes', 'Theme', themes],
  ]
  return `// Generated from generate.mjs
export const layoutClasses = ${JSON.stringify(layoutClasses)} as const
${items
  .map(
    ([
      id,
      type,
      names,
    ]) => `export const ${id} = ${JSON.stringify(names)} as const
export type ${type} = (typeof ${id})[number]`,
  )
  .join('\n')}

export function canvasColor(read:(property:string)=>string, color: Color): string {
  const value = read('--'+color).trim()
  if (!value) throw new Error('TOKEN_SCOPE')
  return value
}
`
}

function reference() {
  const lines = [
    '# Aster design tokens',
    '',
    'Generated by `node packages/tokens/generate.mjs`. Edit the sources in `packages/tokens/src`.',
    '',
    'Design dimensions use px at a 16 px root. CSS uses rem for scalable lengths. Borders, strokes and shadow geometry stay in px.',
  ]
  function table(title, columns, values) {
    lines.push('', '## ' + title, '')
    for (const row of [columns, columns.map(() => '---'), ...values])
      lines.push('| ' + row.join(' | ') + ' |')
  }
  table('Primitive ramps', ['Path', 'sRGB'], Object.entries(primitives))
  function roles(title, names) {
    table(
      title,
      ['Role', 'Light', 'Light alias', 'Dark', 'Dark alias'],
      names.map((name) => [
        name,
        ...themes.flatMap((theme) => {
          const { value, alias } = colorReference[theme][name]
          return [value, alias]
        }),
      ]),
    )
  }
  const names = Object.keys(semantic)
  roles(
    'Semantic colors',
    names.filter((n) => !/^(option|avatar|type)-/.test(n)),
  )
  for (const [key, title] of [
    ['option', 'Option hues'],
    ['avatar', 'Avatar tints'],
    ['type', 'Work item types'],
  ])
    roles(
      title,
      names.filter((n) => n.startsWith(key + '-')),
    )
  roles('Component colors', Object.keys(component))
  table('Font families', ['Role', 'Stack'], Object.entries(font))
  table('Font weights', ['Role', 'Weight'], Object.entries(weight))
  table(
    'Type scale',
    ['Step', 'Size', 'CSS size', 'Line height', 'CSS line height', 'Weight'],
    Object.entries(text).map(([name, v]) => [
      name,
      String(v.size) + 'px',
      rem(v.size),
      String(v.lineHeight) + 'px',
      rem(v.lineHeight),
      v.weight,
    ]),
  )
  function lengths(title, entries) {
    table(
      title,
      ['Role', 'Design', 'CSS'],
      entries.map(([name, size]) => [
        name,
        typeof size === 'number' ? String(size) + 'px' : size,
        cssLength(size),
      ]),
    )
  }
  lengths('Component geometry', [
    ['Spacing step', spacingPx],
    ...Object.entries(form),
    ...Object.entries(control).map(([name, v]) => ['h-control-' + name, v]),
    ...Object.entries(rows).map(([name, v]) => [
      'Row height (' + name + ')',
      v,
    ]),
    ['Table header', tableHeader],
    ['Timeline header', timelineHeader],
    ['Timeline group row', timelineGroup],
    ['Timeline pane minimum', timelinePaneMin],
    ['Timeline strip minimum', timelineStripMin],
    ['Timeline load strip', timelineLoad],
    ...Object.entries(timelineBar).map(([name, v]) => [
      'Timeline bar height (' + name + ')',
      v,
    ]),
    ...Object.entries(timelineBarGap).map(([name, v]) => [
      'Timeline bar gap (' + name + ')',
      v,
    ]),
    ...Object.entries(timelineLanePad).map(([name, v]) => [
      'Timeline lane padding (' + name + ')',
      v,
    ]),
    ...Object.entries(shell),
  ])
  lengths(
    'Breakpoints',
    Object.entries(breakpoint).map(([name, v]) => ['--breakpoint-' + name, v]),
  )
  lengths(
    'Containers',
    Object.entries(container).map(([name, v]) => [
      '--container-' + name + ' (max-w-' + name + ')',
      v,
    ]),
  )
  lengths('Radii', Object.entries(radius))
  table(
    'Elevation',
    ['Role', 'Light', 'Dark'],
    Object.entries(shadow).map(([name, values]) => [name, ...values]),
  )
  lines.push(
    '',
    'The dark overlay and floating shadows use `{semantic.color.border}` for the outer edge.',
  )
  table(
    'Motion',
    ['Utility', 'Value'],
    [
      ...Object.entries(duration).map(([name, v]) => [
        'duration-' + name,
        v + 'ms',
      ]),
      ...Object.entries(delay).map(([name, v]) => ['delay-' + name, v + 'ms']),
      ...Object.entries(ease).map(([name, v]) => ['ease-' + name, v]),
      ...Object.entries(animation).map(([name, v]) => [
        'animate-' + name,
        renderAnimation(name, v),
      ]),
    ],
  )
  table('Layers', ['Role', 'z-index'], Object.entries(layer))
  table('Contrast', ['Pair', 'Theme', 'Ratio', 'Threshold', 'Result'], results)
  return lines.join('\n')
}

const check = process.argv.includes('--check')
function compare(file, expected, actual) {
  if (expected !== actual)
    throw Error(
      `TOKEN_DRIFT ${file}:1 regenerate with node packages/tokens/generate.mjs`,
    )
}

function publicOutput(file, content) {
  assert.doesNotMatch(
    content,
    /primitive\./,
    `TOKEN_PRIVATE ${file}:1 keep primitive paths in the gallery reference`,
  )
}

const ts = (source) =>
  format(source, { parser: 'typescript', singleQuote: true, semi: false })
if (check) fixtures(palette, themes)
for (const [file, content] of [
  ['src/theme.css', stylesheet()],
  [
    'inventory.json',
    await format(JSON.stringify(inventory), { parser: 'json' }),
  ],
  ['src/index.ts', await ts(typescript())],
  [
    'src/reference.ts',
    await ts(`// Generated from generate.mjs
export const colorReference = ${JSON.stringify(colorReference, null, 2)} as const`),
  ],
  [
    '../../docs/design-tokens.md',
    await format(reference(), { parser: 'markdown' }),
  ],
]) {
  const path = new URL(file, import.meta.url)
  if (file === 'src/index.ts' || file === 'src/theme.css') {
    publicOutput(file, content)
    if (check)
      assert.throws(() => publicOutput(file, content + '{primitive.white}'), {
        message: `TOKEN_PRIVATE ${file}:1 keep primitive paths in the gallery reference`,
      })
  }
  if (check) {
    compare(file, content, readFileSync(path, 'utf8'))
    assert.throws(() => compare(file, content, content + '!'), {
      message: `TOKEN_DRIFT ${file}:1 regenerate with node packages/tokens/generate.mjs`,
    })
  } else writeFileSync(path, content)
}
console.log(
  `${check ? 'Verified' : 'Generated'} CSS, TypeScript, CSS probe inventory and Markdown. ${results.length} contrast checks passed.`,
)
