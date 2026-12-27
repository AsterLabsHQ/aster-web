import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import tailwind from '@tailwindcss/vite'
import { parsers as postcss } from 'prettier/plugins/postcss'
import { createHash } from 'node:crypto'
import { build, normalizePath } from 'vite'
import { entryTags, json, read, sources } from '../deps/source.mjs'
import { entryPoint } from '../conflicts/check.mjs'
import { layout } from './classes.mjs'
import { geometry } from './values.mjs'
import { scan } from './policy.mjs'
import {
  previewLink,
  verifyStyles,
  samples,
  verifySamples,
} from '../../tests/css/mutations.mjs'

const stylesheet = read(entryPoint)
const parseCSS = (text) => postcss.css.parse(text, { parser: 'css' })
const atRules = (await parseCSS(stylesheet)).nodes.filter(
  (n) => n.type === 'css-atrule',
)
const rules = (name) => atRules.filter((n) => n.name === name)
const source = /@source\s+["']\.\.\/\.\.\/tokens\/src["'];/
assert.deepEqual(
  rules('import').map((n) => n.params.text.replaceAll('"', "'")),
  ["'tailwindcss' source(none)", "'@aster/tokens/theme.css'"],
)
assert.deepEqual(
  rules('source').map((n) => n.params.replaceAll('"', "'")),
  [
    "'./'",
    "'../../tokens/src'",
    "'../../../apps/web/src'",
    "'../../../domains/*/src/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'",
    "not inline('transition')",
    "not inline('!{block,filter,grid,hidden,inline,table,visible}')",
  ],
)
assert.deepEqual(
  rules('custom-variant').map((n) => n.params.replace(/\s+/g, ' ').trim()),
  ['can-hover (@media (hover: hover) and (pointer: fine))'],
)

// Marker classes exist only as selector hooks for peer-* and group-* variants.
const markers = new Set(['peer', 'group'])
const inventory = json('packages/tokens/inventory.json')
const rem = (px) => String(px / 16) + 'rem'
const mediaQueries = new Map([
  ['(hover:hover)', 'hover'],
  ['(hover:hover)and(pointer:fine)', 'can-hover'],
  ['(prefers-reduced-motion:reduce)', 'motion-reduce'],
  ['(prefers-reduced-motion:no-preference)', 'motion-safe'],
  ...Object.entries(inventory.breakpoint).map(([key, px]) => [
    `(width>=${rem(px)})`,
    key,
  ]),
])
// Every accepted modifier specifies both its permitted target and its driver.
const conditions = new Map()
function register(names, targets, driver) {
  for (const attr of names.split(' '))
    for (const target of targets.split(' ')) {
      const name = target === 'self' ? attr : target + '-' + attr
      conditions.set(name, { name, target, driver, attr })
    }
}
const allTargets = 'self peer group has'
register('hover', allTargets, 'hover')
register('focus focus-visible', 'self peer has', 'focus')
register('checked disabled indeterminate invalid', 'self peer', 'native')
register(
  'aria-busy aria-checked aria-disabled aria-expanded aria-hidden aria-invalid aria-pressed aria-readonly aria-required aria-selected',
  allTargets,
  'aria',
)
for (const [name, width] of Object.entries(inventory.breakpoint))
  conditions.set(name, { target: 'media', name, width, driver: 'width' })
conditions.set('motion-reduce', {
  target: 'media',
  name: 'motion-reduce',
  driver: 'motion',
})
conditions.set('motion-safe', {
  target: 'media',
  name: 'motion-safe',
  driver: 'motion',
})
conditions.set('can-hover', {
  target: 'media',
  name: 'can-hover',
  driver: 'pointer',
})
for (const name of ['before', 'after', 'placeholder'])
  conditions.set(name, { target: 'pseudo', name, pseudo: '::' + name })

function parseVariant(part) {
  const data = /^(?:(has|peer|group)-)?(data-[a-z][a-z0-9-]*)$/.exec(part)
  if (data)
    return {
      name: part,
      target: data[1] ?? 'self',
      driver: 'data',
      attr: data[2],
    }
  return conditions.get(part)
}

function parseToken(token) {
  const parts = token.split(':')
  const base = parts.at(-1)
  if (!base) return null
  const variants = []
  let pseudo = null
  for (const part of parts.slice(0, -1)) {
    const parsed = parseVariant(part)
    if (!parsed) return null
    if (parsed.target === 'pseudo') {
      if (pseudo) return null
      pseudo = parsed.pseudo
    }
    variants.push(parsed)
  }
  // One pointer, one focus target, one motion query and one lower breakpoint per probe.
  for (const driver of ['hover', 'focus', 'width', 'motion', 'pointer'])
    if (variants.filter((v) => v.driver === driver).length > 1) return null
  const native = variants.some(
    (v) => v.driver === 'native' && v.target === 'self',
  )
  if (
    (native && (pseudo || variants.some((v) => v.target === 'has'))) ||
    (pseudo === '::placeholder' && variants.length > 1) ||
    (variants.some((v) => v.driver === 'focus') &&
      variants.some((v) => v.name === 'disabled'))
  )
    return null
  return { base, variants, pseudo, native }
}

function check(entry, names, tokens) {
  const absent = [...tokens].filter((t) => !markers.has(t) && !names.has(t))
  if (absent.length)
    throw Error('CSS-MISSING ' + entry + ' ' + absent.join(', '))
  return new Set([...tokens, ...names].filter((t) => !markers.has(t)))
}

function readClass(nodes, start) {
  const first = nodes[start]
  if (first?.type !== 'selector-class') return null
  let raw = first.value
  let i = start + 1
  // The selector parser splits an escaped decimal at its period.
  while (
    raw.endsWith('\\') &&
    nodes[i]?.type === 'selector-class' &&
    /^\d/.test(nodes[i].value)
  ) {
    raw = raw.slice(0, -1) + '.' + nodes[i].value
    i += 1
  }
  return { token: raw.replaceAll('\\', ''), next: i }
}

function matchConditionNode(node) {
  if (node?.type === 'selector-attribute') {
    const condition = parseVariant(node.attribute)
    if (
      (condition?.driver === 'data' && !node.operator) ||
      (condition?.driver === 'aria' &&
        node.operator === '=' &&
        node.value?.replace(/^['"]|['"]$/g, '') === 'true')
    )
      return node.attribute
  }
  if (node?.type === 'selector-pseudo' && !node.nodes?.length) {
    const name = node.value.slice(1)
    if (['hover', 'focus', 'native'].includes(conditions.get(name)?.driver))
      return name
  }
  return null
}

function matchModifierNode(node) {
  const cond = matchConditionNode(node)
  if (cond) return cond
  if (node?.type === 'selector-pseudo') {
    if (node.value === '::after' || node.value === ':after') return 'after'
    if (node.value === '::before' || node.value === ':before') return 'before'
    if (node.value === '::placeholder') return 'placeholder'
    if (node.value === ':has' && node.nodes?.length === 1) {
      const inner = node.nodes[0]?.nodes
      if (inner?.length === 1) {
        const hasCond = matchConditionNode(inner[0])
        if (hasCond) return 'has-' + hasCond
      }
    }
  }
  return null
}

function matchTail(nodes, start) {
  const list = []
  for (let i = start; i < nodes.length; i += 1) {
    const mod = matchModifierNode(nodes[i])
    if (!mod) return null
    list.push(mod)
  }
  return list
}

function matchSelector(nodes, media) {
  if (!nodes?.length) return null
  let token = null
  let extracted = []
  let spaceRule = false

  // Child-combinator space utilities: :where(.-space-x-1 > :not(:last-child))
  if (
    nodes.length === 1 &&
    nodes[0].type === 'selector-pseudo' &&
    nodes[0].value === ':where' &&
    nodes[0].nodes?.length === 1
  ) {
    const inner = nodes[0].nodes[0].nodes
    const cls = readClass(inner, 0)
    if (
      cls &&
      inner[cls.next]?.type === 'selector-combinator' &&
      inner[cls.next].value === '>' &&
      inner.length === cls.next + 2 &&
      inner[cls.next + 1]?.type === 'selector-pseudo' &&
      inner[cls.next + 1].value === ':not' &&
      inner[cls.next + 1].nodes?.length === 1 &&
      inner[cls.next + 1].nodes[0].nodes?.length === 1 &&
      inner[cls.next + 1].nodes[0].nodes[0].type === 'selector-pseudo' &&
      inner[cls.next + 1].nodes[0].nodes[0].value === ':last-child'
    ) {
      token = cls.token
      spaceRule = true
    } else return null
  } else if (
    // Relational peer-* and group-* wrappers: :is(:where(.peer)[...] ~ .token)...
    nodes[0].type === 'selector-pseudo' &&
    nodes[0].value === ':is' &&
    nodes[0].nodes?.length === 1
  ) {
    const inner = nodes[0].nodes[0].nodes
    const where = inner[0]
    if (
      where?.type !== 'selector-pseudo' ||
      where.value !== ':where' ||
      where.nodes?.length !== 1 ||
      where.nodes[0].nodes?.length !== 1 ||
      where.nodes[0].nodes[0].type !== 'selector-class'
    )
      return null
    const marker = where.nodes[0].nodes[0].value
    if (!markers.has(marker)) return null
    const cond = matchConditionNode(inner[1])
    if (!cond) return null
    const combinator = inner[2]
    if (combinator?.type !== 'selector-combinator') return null
    if (marker === 'peer' && combinator.value !== '~') return null
    if (marker === 'group' && combinator.value.trim() !== '') return null
    const cls = readClass(inner, 3)
    if (!cls) return null
    const innerTail = matchTail(inner, cls.next)
    const outerTail = matchTail(nodes, 1)
    if (!innerTail || !outerTail) return null
    token = cls.token
    extracted = [marker + '-' + cond, ...innerTail, ...outerTail]
  } else {
    const cls = readClass(nodes, 0)
    if (!cls) return null
    const tail = matchTail(nodes, cls.next)
    if (!tail) return null
    token = cls.token
    extracted = tail
  }

  const parsed = parseToken(token)
  if (!parsed) return null
  if (spaceRule && !/^-?space-[xy]-\d+(?:\.5)?$/.test(parsed.base)) return null
  if (!spaceRule && /^-?space-[xy]-\d+(?:\.5)?$/.test(parsed.base)) return null
  const mediaVariants = parsed.variants.filter((v) => v.target === 'media')
  const selectorVariants = parsed.variants.filter((v) => v.target !== 'media')
  if (
    extracted.length !== selectorVariants.length ||
    extracted.some((v, i) => v !== selectorVariants[i].name)
  )
    return null
  const usesHover = selectorVariants.some((v) => v.driver === 'hover')
  if (media.includes('hover') && !usesHover) return null
  const required = media.filter((name) => name !== 'hover')
  if (
    required.length !== mediaVariants.length ||
    mediaVariants.some(({ name }) => !required.includes(name))
  )
    return null
  return token
}

const normalizeParams = (params) =>
  params
    .replace(/\s+/g, ' ')
    .replace(/\s*([():,]|>=)\s*/g, '$1')
    .trim()

async function selectors(css) {
  const names = new Set()
  function traverse(n, media = []) {
    if (n.type === 'css-atrule' && n.name === 'import')
      throw Error('CSS-EXTERNAL inline build imports')
    if (n.type === 'css-rule' && n.nodes.some((x) => x.type === 'css-decl')) {
      for (const { nodes } of n.selector.nodes) {
        const token = matchSelector(nodes, media)
        if (token) names.add(token)
      }
    }
    if (n.type === 'css-root')
      for (const child of n.nodes ?? []) traverse(child, media)
    else if (n.type === 'css-atrule') {
      if (n.name === 'layer')
        for (const child of n.nodes ?? []) traverse(child, media)
      else if (n.name === 'media') {
        const normalized = normalizeParams(n.raws.params)
        const variants = mediaQueries.has(normalized)
          ? [mediaQueries.get(normalized)]
          : normalized
              .split(/\s*and\s*/)
              .map((query) => mediaQueries.get(query))
        if (variants.every(Boolean))
          for (const child of n.nodes ?? [])
            traverse(child, [...media, ...variants])
      } else if (
        n.name === 'supports' &&
        normalizeParams(n.raws.params) === '(color:color-mix(in lab,red,red))'
      )
        for (const child of n.nodes ?? []) traverse(child, media)
    }
  }
  traverse(await parseCSS(css))
  return names
}

async function linked(entry, load, manifest) {
  const tags = await entryTags(load(entry), (at) => `CSS-BASE ${entry} ${at}`)
  // Storybook embeds its font faces and preview shell CSS in the template.
  const preview = new Set([
    'e1b9d593f682e8531e17e994a50475277d1177f05e946c397684b9a5bfd7400b',
    '1847ef560f040914df56fff27b2c9ffdd602c2b82b39db04fa1bab73c018dd20',
  ])
  const styles = []
  const names = new Set()
  const links = new Set(),
    scripts = new Set()
  function asset(path) {
    assert.match(path, /^(?:\.\/|\/)?assets\/[\w.-]+$/, 'CSS-ENTRY ' + entry)
    return path.replace(/^\.?\//, '')
  }
  for (const { node, name, attrs, at } of tags) {
    if (name === 'style') {
      const css = node.children.map((c) => c.value).join('')
      if (
        entry !== 'iframe.html' ||
        node.attrs.length ||
        !preview.delete(createHash('sha256').update(css).digest('hex'))
      )
        throw Error('CSS-STYLE ' + entry + ' ' + at)
      styles.push(css)
    }
    if (name === 'link') {
      const path = asset(attrs.href)
      const preload = attrs.rel === 'modulepreload'
      if (
        (preload
          ? !path.endsWith('.js')
          : attrs.rel !== 'stylesheet' || !path.endsWith('.css')) ||
        ('type' in attrs && (preload || attrs.type !== 'text/css')) ||
        ('crossorigin' in attrs &&
          ![null, '', 'anonymous'].includes(attrs.crossorigin)) ||
        Object.keys(attrs).length !== node.attrs.length ||
        links.has(path) ||
        Object.keys(attrs).some(
          (k) => !['rel', 'href', 'type', 'crossorigin'].includes(k),
        )
      )
        throw Error('CSS-LINK ' + entry + ' ' + path)
      const file = load(path)
      assert.ok(file?.length, 'CSS-ENTRY ' + path)
      if (!preload) {
        links.add(path)
        styles.push(file)
        for (const name of await selectors(file))
          if (entry !== 'iframe.html' || !name.startsWith('sb-'))
            names.add(name)
      }
    }
    if (
      name === 'script' &&
      attrs.type === 'module' &&
      attrs.src?.includes('assets/')
    ) {
      const path = asset(attrs.src)
      assert.ok(load(path).length, 'CSS-ENTRY ' + path)
      scripts.add(path)
    }
  }
  assert.ok(links.size && scripts.size, 'CSS-ENTRY ' + entry)
  if (manifest) {
    const seen = new Set()
    const expected = new Set()
    function visit(key) {
      if (seen.has(key)) return
      seen.add(key)
      const chunk = manifest[key]
      assert.ok(chunk && load(chunk.file)?.length, 'CSS-ENTRY ' + key)
      for (const css of chunk.css ?? []) expected.add(css)
      for (const child of chunk.imports ?? []) visit(child)
    }
    assert.equal(manifest[entry].isEntry, true)
    const script = new Set([manifest[entry].file])
    assert.deepEqual(scripts, script, 'CSS-SCRIPT ' + entry)
    visit(entry)
    assert.deepEqual(links, expected, 'CSS-LINKS ' + entry)
  }
  return { names, styles }
}

// Selector discovery fixtures: passing and failing forms.
assert.deepEqual(
  await selectors(String.raw`.gap-1\.5{gap:.375rem}.gap-2.active{gap:0}`),
  new Set(['gap-1.5']),
)
assert.deepEqual(
  await selectors(
    String.raw`
      .data-active\:bg-muted[data-active]{background-color:var(--muted)}
      .data-checked\:bg-primary[data-checked]{background-color:var(--primary)}
      .aria-selected\:bg-muted[aria-selected=true]{background-color:var(--muted)}
      .aria-invalid\:border-destructive[aria-invalid="true"]{border-color:var(--destructive)}
      .after\:absolute:after{content:var(--tw-content);position:absolute}
      .before\:inset-0::before{content:var(--tw-content);inset:0}
      .data-active\:after\:-bottom-px[data-active]:after{content:var(--tw-content);bottom:-1px}
      .placeholder\:text-placeholder::placeholder{color:var(--placeholder)}
      .has-data-disabled\:cursor-not-allowed:has([data-disabled]){cursor:not-allowed}
      :is(:where(.peer)[data-disabled]~.peer-data-disabled\:opacity-60){opacity:.6}
      :is(:where(.peer):focus-visible~.peer-focus-visible\:block){display:block}
      .has-focus-visible\:block:has(:focus-visible){display:block}
      :is(:where(.group)[data-active] .group-data-active\:text-foreground){color:var(--foreground)}
      @media (hover:hover){
        .hover\:bg-accent:hover{background-color:var(--accent)}
        :is(:where(.group):hover .group-hover\:bg-accent){background-color:var(--accent)}
      }
      @media (width >= 45rem){.md\:grid{display:grid}}
      @media (width>=60rem){.lg\:flex{display:flex}}
      @media (prefers-reduced-motion:reduce){
        .motion-reduce\:animate-none{animation:none}
        .motion-reduce\:data-starting-style\:scale-100[data-starting-style]{scale:100% 100%}
      }
      @media (prefers-reduced-motion:no-preference){
        .motion-safe\:animate-pulse{animation:var(--aster-animate-pulse)}
        .motion-safe\:transition-\[translate\,width\]{transition-property:translate,width}
      }
      @media (hover: hover) and (pointer: fine){
        .can-hover\:opacity-0{opacity:0}
      }
      .data-popup-open\:opacity-100[data-popup-open]{opacity:1}
      .transition-\[opacity\,scale\]{transition-property:opacity,scale}
      .origin-\(--transform-origin\){transform-origin:var(--transform-origin)}
      .data-ending-style\:duration-fast[data-ending-style]{transition-duration:var(--aster-transition-duration-fast)}
      .data-ending-style\:ease-exit[data-ending-style]{transition-timing-function:var(--aster-ease-exit)}
      .data-highlighted\:bg-accent[data-highlighted]{background-color:var(--accent)}
      :where(.-space-x-1>:not(:last-child)){margin-inline-end:-.25rem}
      :where(.space-y-2>:not(:last-child)){margin-block-end:.5rem}
    `,
  ),
  new Set([
    'data-active:bg-muted',
    'data-checked:bg-primary',
    'aria-selected:bg-muted',
    'aria-invalid:border-destructive',
    'after:absolute',
    'before:inset-0',
    'data-active:after:-bottom-px',
    'placeholder:text-placeholder',
    'has-data-disabled:cursor-not-allowed',
    'peer-data-disabled:opacity-60',
    'peer-focus-visible:block',
    'has-focus-visible:block',
    'group-data-active:text-foreground',
    'hover:bg-accent',
    'group-hover:bg-accent',
    'md:grid',
    'lg:flex',
    'motion-reduce:animate-none',
    'motion-reduce:data-starting-style:scale-100',
    'motion-safe:animate-pulse',
    'motion-safe:transition-[translate,width]',
    'can-hover:opacity-0',
    'data-popup-open:opacity-100',
    'transition-[opacity,scale]',
    'origin-(--transform-origin)',
    'data-ending-style:duration-fast',
    'data-ending-style:ease-exit',
    'data-highlighted:bg-accent',
    '-space-x-1',
    'space-y-2',
  ]),
)
assert.deepEqual(
  await selectors(
    String.raw`
      .data-active\:bg-muted{background-color:var(--muted)}
      .data-active\:bg-muted[data-other]{background-color:var(--muted)}
      .aria-selected\:bg-muted[aria-selected=false]{background-color:var(--muted)}
      .aria-invald\:border-destructive[aria-invald=true]{border-color:var(--destructive)}
      .hver\:bg-accent:hover{background-color:var(--accent)}
      .after\:absolute{position:absolute}
      .before\:inset-0:after{inset:0}
      .has-data-disabled\:cursor-not-allowed[data-disabled]{cursor:not-allowed}
      :is(:where(.group)[data-disabled]~.peer-data-disabled\:opacity-60){opacity:.6}
      :is(:where(.peer)[data-disabled] .peer-data-disabled\:opacity-60){opacity:.6}
      :is(:where(.group)[data-active]~.group-data-active\:text-foreground){color:var(--foreground)}
      @media (hover:hover){.grid{display:grid}}
      @media (width>=60rem){.md\:grid{display:grid}}
      @media (width>=46rem){.lg\:flex{display:flex}}
      .lg\:grid{display:grid}
      .motion-reduce\:animate-none{animation:none}
      @media (prefers-reduced-motion:reduce){.animate-none{animation:none}}
      @media (prefers-reduced-motion:reduce){.motin-reduce\:animate-none{animation:none}}
      .motion-safe\:animate-pulse{animation:none}
      @media (prefers-reduced-motion:reduce){.motion-safe\:animate-pulse{animation:none}}
      .can-hover\:opacity-0{opacity:0}
      @media (hover:hover){.can-hover\:opacity-0{opacity:0}}
      @media (pointer:fine){.can-hover\:opacity-0{opacity:0}}
      :where(.grid>:not(:last-child)){display:grid}
      .-space-x-1{margin-inline-end:-.25rem}
    `,
  ),
  new Set(),
)
assert.deepEqual(check('fixture', new Set(), ['peer', 'group']), new Set())
for (const badMarker of ['peeer', 'grup', 'hver:bg-accent', 'nonexistent']) {
  assert.throws(() => check('fixture', new Set(), [badMarker]), {
    message: 'CSS-MISSING fixture ' + badMarker,
  })
}

const shadow = 'box-shadow:' + '0 0 #0000,'.repeat(4)
const ringShadow = (px) =>
  `box-shadow:0 0 #0000,0 0 #0000,0 0 #0000,0 0 0 ${px}px currentColor,0 0 #0000`
const lengths = {
  w: 'width',
  h: 'height',
  'min-w': 'min-width',
  'min-h': 'min-height',
  'max-w': 'max-width',
  'max-h': 'max-height',
  start: 'inset-inline-start',
}
const probeVars = new Map(
  [...geometry.keys()]
    .filter((v) => v !== '--row-h')
    .map((v, i) => [
      v,
      v === '--transform-origin' ? '10px 20px' : 43 + i * 13 + 'px',
    ]),
)
const declarations = new Map()
for (const [variable, utilities] of geometry)
  for (const family of utilities)
    declarations.set(family + '-(' + variable + ')', (size) => {
      const value = probeVars.get(variable) ?? rem(size)
      return (
        {
          origin: 'transform-origin:' + value,
          size: 'height:' + value + ';width:' + value,
          'translate-x': 'translate:' + value + ' 0',
          'translate-y': 'translate:0 ' + value,
        }[family] ?? lengths[family] + ':' + value
      )
    })
const defaults = {
  'overflow-auto': 'overflow:auto',
  'overflow-x-auto': 'overflow-x:auto',
  'overflow-y-auto': 'overflow-y:auto',
  'overflow-x-clip': 'overflow-x:clip',
  'overflow-y-visible': 'overflow-y:visible',
  'overflow-x-hidden': 'overflow-x:hidden',
  'overflow-y-hidden': 'overflow-y:hidden',
  'overscroll-contain': 'overscroll-behavior:contain',
  isolate: 'isolation:isolate',
  'pointer-events-none': 'pointer-events:none',
  'pointer-events-auto': 'pointer-events:auto',
  'touch-none': 'touch-action:none',
  invisible: 'visibility:hidden',
  collapse: 'visibility:collapse',
  'rotate-45': 'rotate:45deg',
  'rotate-90': 'rotate:90deg',
  'rotate-180': 'rotate:180deg',
  'text-center': 'text-align:center',
  'h-0': 'height:0px',
  'h-full': 'height:100%',
  'min-h-0': 'min-height:0',
  'min-h-full': 'min-height:100%',
  'whitespace-pre-wrap': 'white-space:pre-wrap',
  resize: 'resize:both',
  'resize-none': 'resize:none',
  'items-end': 'align-items:flex-end',
  'items-baseline': 'align-items:baseline',
  contents: 'display:contents',
  'content-start': 'align-content:flex-start',
  'grid-flow-col': 'grid-auto-flow:column',
  'auto-cols-fr': 'grid-auto-columns:minmax(0,1fr)',
  'auto-rows-fr': 'grid-auto-rows:minmax(0,1fr)',
  'auto-rows-max': 'grid-auto-rows:max-content',
  'col-span-full': 'grid-column:1 / -1',
  'whitespace-nowrap': 'white-space:nowrap',
  'border-x': 'border-inline-style:solid;border-inline-width:1px',
  'border-l-3': 'border-left-style:solid;border-left-width:3px',
  'outline-none': 'outline-style:none',
  'outline-2': 'outline-style:solid;outline-width:2px',
  'outline-offset-2': 'outline-offset:2px',
  '-outline-offset-2': 'outline-offset:-2px',
  '-outline-offset-3': 'outline-offset:-3px',
  'outline-current': 'outline-color:currentColor',
  'cursor-crosshair': 'cursor:crosshair',
  'cursor-col-resize': 'cursor:col-resize',
  'top-full': 'top:100%',
  'bottom-full': 'bottom:100%',
  'no-underline': 'text-decoration-line:none',
  'cursor-grab': 'cursor:grab',
  'cursor-grabbing': 'cursor:grabbing',
  'justify-end': 'justify-content:flex-end',
  'items-stretch': 'align-items:stretch',
  'text-end': 'text-align:end',
  grow: 'flex-grow:1',
  'base-ui-disable-scrollbar': 'scrollbar-width:none',
  'w-max': 'width:max-content',
  'min-w-max': 'min-width:max-content',
  'max-w-max': 'max-width:max-content',
  'wrap-anywhere': 'overflow-wrap:anywhere',
  'transition-none': 'transition-property:none',
  visible: 'visibility:visible',
  static: 'position:static',
  relative: 'position:relative',
  absolute: 'position:absolute',
  sticky: 'position:sticky',
  fixed: 'position:fixed',
  ring: ringShadow(1),
  container: 'width:100%;max-width:60rem',
  outline: 'outline-style:solid;outline-width:1px',
  grid: 'display:grid',
  flex: 'display:flex',
  // Names in the code of domains/work-items that read as classes.
  filter: 'filter:none',
  table: 'display:table',
  'inline-flex': 'display:inline-flex',
  inline: 'display:inline',
  'inline-block': 'display:inline-block',
  block: 'display:block',
  hidden: 'display:none',
  'flex-1': 'flex:1',
  'flex-col': 'flex-direction:column',
  'flex-col-reverse': 'flex-direction:column-reverse',
  'flex-wrap': 'flex-wrap:wrap',
  'overflow-visible': 'overflow:visible',
  'items-center': 'align-items:center',
  'items-start': 'align-items:flex-start',
  'self-stretch': 'align-self:stretch',
  'justify-between': 'justify-content:space-between',
  'justify-center': 'justify-content:center',
  'place-items-center': 'place-items:center',
  'min-w-0': 'min-width:0',
  'w-full': 'width:100%',
  'w-11/12': 'width:91.6667%',
  'max-w-1/3': 'max-width:33.3333%',
  'max-h-5/6': 'max-height:83.3333%',
  'top-1/12': 'top:8.33333%',
  'max-h-11/12': 'max-height:91.6667%',
  'w-2/3': 'width:66.666667%',
  'max-w-full': 'max-width:100%',
  'max-h-full': 'max-height:100%',
  'object-contain': 'object-fit:contain',
  'max-w-1/2': 'max-width:50%',
  'size-full': 'width:100%;height:100%',
  'h-px': 'height:1px',
  'w-px': 'width:1px',
  'h-dvh': 'height:100dvh',
  'min-h-dvh': 'min-height:100dvh',
  'shrink-0': 'flex-shrink:0',
  'ml-auto': 'margin-left:auto',
  'min-w-full': 'min-width:100%',
  italic: 'font-style:italic',
  underline: 'text-decoration-line:underline',
  'list-disc': 'list-style-type:disc',
  'list-decimal': 'list-style-type:decimal',
  'underline-offset-2': 'text-underline-offset:2px',
  'align-bottom': 'vertical-align:bottom',
  'align-top': 'vertical-align:top',
  'align-text-bottom': 'vertical-align:text-bottom',
  'border-l-2': 'border-left-style:solid;border-left-width:2px',
  'text-right': 'text-align:right',
  'tabular-nums': 'font-variant-numeric:tabular-nums',
  'transition-colors':
    'transition-property:color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,--tw-gradient-from,--tw-gradient-via,--tw-gradient-to',
  'transition-opacity': 'transition-property:opacity',
  'transition-transform':
    'transition-property:transform,translate,scale,rotate',
  'transition-[opacity,scale]': 'transition-property:opacity,scale',
  'transition-[translate,width]': 'transition-property:translate,width',
  'top-1/2': 'top:50%',
  'left-1/2': 'left:50%',
  'left-full': 'left:100%',
  '-translate-x-1/2': 'translate:-50% 0',
  '-translate-y-1/2': 'translate:0 -50%',
  'cursor-default': 'cursor:default',
  'mx-auto': 'margin-inline:auto',
  'cursor-pointer': 'cursor:pointer',
  'cursor-text': 'cursor:text',
  'cursor-not-allowed': 'cursor:not-allowed',
  'opacity-0': 'opacity:0',
  'opacity-10': 'opacity:.1',
  'opacity-40': 'opacity:.4',
  'fill-none': 'fill:none',
  'stroke-1': 'stroke-width:1',
  'stroke-2': 'stroke-width:2',
  'inset-ring-2':
    'box-shadow:0 0 #0000,inset 0 0 0 2px currentColor,0 0 #0000,0 0 #0000,0 0 #0000',
  'opacity-60': 'opacity:.6',
  'opacity-100': 'opacity:1',
  border: 'border-style:solid;border-width:1px',
  'border-dashed': 'border-style:dashed',
  'border-2': 'border-style:solid;border-width:2px',
  'border-t': 'border-top-style:solid;border-top-width:1px',
  'border-t-2': 'border-top-style:solid;border-top-width:2px',
  'border-r': 'border-right-style:solid;border-right-width:1px',
  'border-b': 'border-bottom-style:solid;border-bottom-width:1px',
  'border-l': 'border-left-style:solid;border-left-width:1px',
  'border-l-0': 'border-left-width:0px',
  'border-r-0': 'border-right-width:0px',
  'border-t-current': 'border-top-color:currentColor',
  'border-transparent': 'border-color:transparent',
  'bg-transparent': 'background-color:transparent',
  'bg-current': 'background-color:currentColor',
  'overflow-hidden': 'overflow:hidden',
  'object-cover': 'object-fit:cover',
  'text-left': 'text-align:left',
  'box-decoration-clone': 'box-decoration-break:clone',
  'select-none': 'user-select:none',
  truncate: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap',
  'line-clamp-2':
    'overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2',
  'sr-only':
    'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border-width:0',
}

function declaration(name, index, size) {
  const {
    palette,
    spacingPx,
    text,
    control,
    weight,
    font,
    radius,
    layer,
    duration,
    delay,
    ease,
    animation,
  } = inventory
  if (declarations.has(name)) return { css: declarations.get(name)(size) }
  if (name === 'animate-none')
    return { css: 'animation:none', animatedBase: true }
  if (Object.hasOwn(defaults, name)) {
    const timing =
      name.startsWith('transition') && name !== 'transition-none'
        ? `;transition-duration:${duration.base}ms;transition-timing-function:${ease.enter}`
        : ''
    return { css: defaults[name] + timing }
  }
  if (name.startsWith('animate-')) {
    const role = name.slice(8)
    if (Object.hasOwn(animation, role)) {
      const spec =
        role === 'pulse'
          ? `aster-pulse ${String(animation[role])}ms ease-in-out infinite`
          : `aster-spin ${String(animation[role])}ms linear infinite`
      return { css: 'animation:' + spec }
    }
  }
  if (name.startsWith('size-control-')) {
    const role = name.slice(13)
    if (Object.hasOwn(control, role)) {
      const length = rem(control[role])
      return { css: 'width:' + length + ';height:' + length }
    }
  }
  const scale = /^scale-(\d+)$/.exec(name)
  if (scale) return { css: `scale:${scale[1]}% ${scale[1]}%` }
  const step = text[name.slice(5)]
  if (name.startsWith('text-') && step)
    return {
      css:
        'font-size:' +
        rem(step.size) +
        ';line-height:' +
        rem(step.lineHeight) +
        ';font-weight:' +
        step.weight,
    }
  const line = /^(col|row)-(start|span)-(\d+)$/.exec(name)
  if (line) {
    const axis = line[1] === 'col' ? 'grid-column' : 'grid-row'
    const [, , kind, count] = line
    return {
      css:
        kind === 'start'
          ? `${axis}-start:${count}`
          : `${axis}:span ${count} / span ${count}`,
    }
  }
  const corners = /^rounded-([lr])-(\w+)$/.exec(name)
  if (corners && Object.hasOwn(radius, corners[2])) {
    const side = corners[1] === 'l' ? 'left' : 'right'
    const length = rem(radius[corners[2]])
    return {
      css: ['top', 'bottom']
        .map((edge) => `border-${edge}-${side}-radius:${length}`)
        .join(';'),
    }
  }
  const elevation = inventory.shadow[name.slice(7)]
  if (name.startsWith('shadow-') && elevation)
    return { css: shadow + elevation[index] }
  for (const [prefix, values, key, unit = ''] of [
    ['rounded-', radius, 'border-radius', 'rem'],
    ['w-', inventory.container, 'width', 'rem'],
    ['max-w-', inventory.container, 'max-width', 'rem'],
    ['font-', weight, 'font-weight'],
    ['font-', font, 'font-family'],
    ['w-', inventory.form, 'width', 'rem'],
    ['min-h-', inventory.form, 'min-height', 'rem'],
    ['max-h-', inventory.form, 'max-height', 'rem'],
    ['h-control-', control, 'height', 'rem'],
    ['min-h-control-', control, 'min-height', 'rem'],
    ['duration-', duration, 'transition-duration', 'ms'],
    ['delay-', delay, 'transition-delay', 'ms'],
    ['ease-', ease, 'transition-timing-function'],
    ['z-', layer, 'z-index'],
  ]) {
    const role = name.slice(prefix.length)
    if (name.startsWith(prefix) && Object.hasOwn(values, role))
      return {
        css:
          key +
          ':' +
          (unit === 'rem' ? rem(values[role]) : values[role] + unit),
      }
  }
  const ringWidth = /^ring-(\d+)$/.exec(name)
  if (ringWidth) return { css: ringShadow(ringWidth[1]) }
  const square = /^size-(\d+(?:\.5)?)$/.exec(name)
  if (square) {
    const length = rem(Number(square[1]) * spacingPx)
    return { css: 'width:' + length + ';height:' + length }
  }
  if (name === 'translate-x-3')
    return { css: 'translate:' + rem(3 * spacingPx) + ' 0' }
  if (name === 'translate-y-2')
    return { css: 'translate:0 ' + rem(2 * spacingPx) }
  if (name === 'basis-48') return { css: 'flex-basis:' + rem(48 * spacingPx) }
  if (name === '-mx-4') return { css: 'margin-inline:' + rem(-4 * spacingPx) }
  const dim = /^(min-h|max-h|min-w|max-w|h|w)-(\d+(?:\.5)?)$/.exec(name)
  if (dim) {
    const key = lengths[dim[1]]
    return { css: key + ':' + rem(Number(dim[2]) * spacingPx) }
  }
  const pos =
    /^(-)?(inset(?:-[xy])?|top|right|bottom|left)-(\d+(?:\.5)?|px)$/.exec(name)
  if (pos) {
    const [, neg, side, raw] = pos
    const key =
      side === 'inset-x'
        ? 'inset-inline'
        : side === 'inset-y'
          ? 'inset-block'
          : side
    const amount =
      raw === 'px'
        ? neg
          ? '-1px'
          : '1px'
        : rem((neg ? -1 : 1) * Number(raw) * spacingPx)
    return { css: key + ':' + amount }
  }
  const spaceBetween = /^(-)?space-([xy])-(\d+(?:\.5)?)$/.exec(name)
  if (spaceBetween) {
    const [, neg, axis, n] = spaceBetween
    const key = axis === 'x' ? 'margin-inline-end' : 'margin-block-end'
    const amount = rem((neg ? -1 : 1) * Number(n) * spacingPx)
    return { css: key + ':' + amount, childSpace: true }
  }
  const columns = /^grid-cols-(\d+)$/.exec(name)
  const gap = /^gap-([xy])-(\d+(?:\.5)?)$/.exec(name)
  if (gap) {
    const axis = gap[1] === 'x' ? 'column' : 'row'
    return { css: axis + '-gap:' + rem(Number(gap[2]) * spacingPx) }
  }
  if (columns)
    return {
      css: 'grid-template-columns:repeat(' + columns[1] + ',minmax(0,1fr))',
    }
  if (name === '-mx-2') return { css: 'margin-inline:' + rem(-2 * spacingPx) }
  if (name === '-mr-1') return { css: 'margin-right:' + rem(-spacingPx) }
  if (name === '-ml-2') return { css: 'margin-left:' + rem(-2 * spacingPx) }
  if (name === '-mb-px') return { css: 'margin-bottom:-1px' }
  const space = /^(gap|[pm][xytrblse]?)-(\d+(?:\.5)?|px)$/.exec(name)
  if (space) {
    const [, family, n] = space
    const key = { p: 'padding', m: 'margin', g: 'gap' }[family[0]]
    const side = {
      x: 'inline',
      y: 'block',
      t: 'top',
      r: 'right',
      b: 'bottom',
      l: 'left',
      s: 'inline-start',
      e: 'inline-end',
    }[family[1]]
    return {
      css:
        key +
        (side ? '-' + side : '') +
        ':' +
        (n === 'px' ? '1px' : rem(Number(n) * spacingPx)),
    }
  }
  const current = /^(bg|text|border)-current\/(\d+)$/.exec(name)
  if (current) {
    const [, channel, alpha] = current
    const key = {
      bg: 'background-color',
      text: 'color',
      border: 'border-color',
    }[channel]
    return {
      css: `${key}:color-mix(in oklab,currentColor ${alpha}%,transparent)`,
    }
  }
  const match =
    /^(bg|text|border|accent|ring|inset-ring|stroke|fill|outline)-([\w-]+)(?:\/(\d+))?$/.exec(
      name,
    )
  if (!match || !Object.hasOwn(palette, match[2])) return undefined
  const [, channel, role, alpha] = match
  const color = palette[role][index]
  const opacity = `color-mix(in oklab,${color} ${alpha}%,transparent)`
  const value = alpha ? opacity : color
  if (channel === 'stroke' || channel === 'fill')
    return { css: channel + ':' + value }
  if (channel === 'inset-ring')
    return { css: 'color:' + value, readVar: '--tw-inset-ring-color' }
  if (channel === 'ring')
    return { css: 'color:' + value, readVar: '--tw-ring-color' }
  const key = {
    bg: 'background-color',
    text: 'color',
    border: 'border-color',
    accent: 'accent-color',
    outline: 'outline-color',
  }[channel]
  return { css: key + ':' + value }
}

function cases(entry, tokens) {
  const result = []
  for (const [index, theme] of ['light', 'dark'].entries())
    for (const [density, size] of Object.entries(inventory.rows)) {
      const assertions = []
      for (const token of tokens) {
        const parsed = parseToken(token)
        const decl = parsed && declaration(parsed.base, index, size)
        if (!decl) throw Error(`CSS-UNCOVERED ${entry} ${token}`)
        const conditions = parsed.variants.filter((v) => v.target !== 'pseudo')
        assertions.push({
          token,
          native: parsed.native,
          css: decl.css,
          pseudo: parsed.pseudo,
          childSpace: Boolean(decl.childSpace),
          animatedBase: Boolean(decl.animatedBase),
          readVar: decl.readVar ?? null,
          conditions,
        })
      }
      for (const [role, colors] of Object.entries(inventory.palette))
        assertions.push({
          token: '--' + role,
          css: 'color:' + colors[index],
          pseudo: null,
          childSpace: false,
          animatedBase: false,
          readVar: null,
          conditions: [],
        })
      result.push({ theme, density, assertions })
    }
  return result
}

async function computed(page, entry, styles, tokens) {
  const matrix = cases(entry, tokens)
  await page.setContent(
    `<main style="color:rgb(1,2,3);${[...probeVars].map(([k, v]) => k + ':' + v).join(';')}">` +
      '<div id="group" class="group" style="position:relative;display:flex;flex-direction:column;align-items:start;width:100%;height:100px">' +
      '<input id="peer" class="peer" type="checkbox" style="position:absolute;top:0;right:0">' +
      '<div id="probe" tabindex="0"><div id="child1" tabindex="-1">a</div><div id="child2">b</div></div>' +
      '<input id="native" type="checkbox" style="position:absolute;top:0;right:50%">' +
      '</div>' +
      '<div style="position:relative;display:flex;flex-direction:column;align-items:start;width:100%;height:100px">' +
      '<div id="ref"><div>a</div><div>b</div></div>' +
      '</div>' +
      '<input id="input" placeholder="probe">' +
      '</main>',
  )
  await page.addStyleTag({
    content:
      '#probe::before,#probe::after{display:block}' +
      '@layer base{:where(#probe[data-animated],#ref[data-animated]){animation:aster-spin 1s linear infinite}}',
  })
  for (const content of styles) await page.addStyleTag({ content })

  await probeMatrix(page, entry, matrix)
  const viewport = page.viewportSize()
  for (const boundary of Object.values(inventory.breakpoint)) {
    const responsive = matrix.map((cell) => ({
      ...cell,
      assertions: cell.assertions.filter((a) =>
        a.conditions.some((c) => c.width === boundary),
      ),
    }))
    if (!responsive[0].assertions.length) continue
    try {
      for (const width of [boundary - 1, boundary]) {
        await page.setViewportSize({ ...viewport, width })
        await probeMatrix(page, entry, responsive)
      }
    } finally {
      await page.setViewportSize(viewport)
    }
  }
}

async function probeMatrix(page, entry, matrix) {
  const items = matrix[0].assertions
  const hovered = (a) => {
    const c = a.conditions.find((c) => c.driver === 'hover')
    if (!c) return
    if (c.target === 'peer') return 'peer'
    return a.native ? 'native' : 'child1'
  }
  const modes = new Set(items.map(hovered))
  modes.add(undefined)
  const reduced = items.some((a) =>
    a.conditions.some((c) => c.driver === 'motion'),
  )
  const pointer = items.some((a) =>
    a.conditions.some((c) => c.driver === 'pointer'),
  )
  const cdp = pointer ? await page.context().newCDPSession(page) : null
  const samples = new Set()
  try {
    for (const touch of pointer ? [false, true] : [false]) {
      if (cdp)
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: touch })
      for (const motion of !touch && reduced ? [false, true] : [false]) {
        await page.emulateMedia({
          reducedMotion: motion ? 'reduce' : 'no-preference',
        })
        for (const hover of touch ? [undefined] : modes) {
          const subset = matrix.map((cell) => ({
            ...cell,
            assertions: cell.assertions.filter(
              (a) =>
                (!touch || a.conditions.some((c) => c.driver === 'pointer')) &&
                (!hover || hovered(a) === hover) &&
                (!motion || a.conditions.some((c) => c.driver === 'motion')),
            ),
          }))
          if (!subset[0].assertions.length) continue
          if (
            subset[0].assertions.some((a) =>
              a.conditions.some((c) => c.driver === 'focus'),
            )
          )
            await page.keyboard.press('Tab')
          if (hover) {
            const target = page.locator('#' + hover)
            await target.hover()
          } else await page.mouse.move(600, 600)
          const result = await page.evaluate(
            ({ touch, motion, hover, matrix }) => {
              const get = (id) => document.getElementById(id)
              const scope = document.querySelector('main'),
                ref = get('ref')
              const positives = []
              for (const { theme, density, assertions } of matrix) {
                Object.assign(scope.dataset, { theme, density })
                for (const {
                  token,
                  css,
                  conditions,
                  pseudo,
                  native,
                  animatedBase,
                  readVar,
                  childSpace,
                } of assertions) {
                  const el = get(
                    native
                      ? 'native'
                      : pseudo === '::placeholder'
                        ? 'input'
                        : 'probe',
                  )
                  const targets = {
                    self: el,
                    group: get('group'),
                    peer: get('peer'),
                    has: get('child1'),
                  }
                  const local = conditions.filter(
                    (c) => c.target !== 'media' && c.driver !== 'hover',
                  )
                  const env = conditions.every((c) =>
                    c.driver === 'hover'
                      ? Boolean(hover)
                      : c.driver === 'pointer'
                        ? !touch
                        : c.driver === 'motion'
                          ? c.name === 'motion-reduce'
                            ? motion
                            : !motion
                          : !c.width || innerWidth >= c.width,
                  )
                  function activate(c, on) {
                    const node = targets[c.target]
                    if (c.driver === 'focus') {
                      if (on) node.focus({ preventScroll: true })
                      else node.blur()
                    } else if (c.driver === 'native') {
                      if (c.attr === 'invalid')
                        node.setCustomValidity(on ? 'error' : '')
                      else node[c.attr] = on
                    } else if (c.driver === 'aria' && on)
                      node.setAttribute(c.attr, 'true')
                    else node.toggleAttribute(c.attr, on)
                  }
                  const detail = [token, theme, density]
                  // Test the intersection, then remove exactly one prerequisite.
                  for (const off of [null, ...(env ? local : [])]) {
                    const active = env && !off
                    for (const c of local) activate(c, c !== off)
                    if (animatedBase) el.setAttribute('data-animated', '')
                    ref.style.cssText = css
                    const keys = [...ref.style]
                    const read = () =>
                      getComputedStyle(childSpace ? targets.has : el, pseudo)
                    if (conditions.length && css === 'display:block')
                      el.className = 'hidden'
                    const baseline = active ? getComputedStyle(ref) : read()
                    const expected = keys.map((k) =>
                      baseline.getPropertyValue(k),
                    )
                    if (token.startsWith('--'))
                      el.style.color = 'var(' + token + ')'
                    else {
                      el.classList.add(token)
                      if (readVar) el.style.color = 'var(' + readVar + ')'
                    }
                    const actual = read()
                    const drivers = conditions.filter((c) =>
                      ['native', 'focus', 'hover'].includes(c.driver),
                    )
                    const badDriver = drivers.some(
                      (c) =>
                        (c.driver === 'hover'
                          ? document.querySelector(
                              '#' + targets[c.target].id + ':hover',
                            ) !== null
                          : targets[c.target].matches(':' + c.attr)) !==
                        (c.driver === 'hover' ? Boolean(hover) : c !== off),
                    )
                    const mismatch =
                      !keys.length ||
                      keys.some(
                        (k, i) =>
                          actual.getPropertyValue(k) !== expected[i] ||
                          (active &&
                            childSpace &&
                            getComputedStyle(get('child2')).getPropertyValue(
                              k,
                            ) === expected[i]),
                      )
                    if (badDriver || mismatch)
                      return {
                        detail: [
                          ...detail,
                          ...(active ? conditions.map((c) => c.name) : []),
                        ].join(' '),
                        hover: conditions.some((c) => c.driver === 'hover'),
                      }
                    if (active) positives.push(detail.join(' '))
                    for (const c of local) activate(c, false)
                    el.removeAttribute('data-animated')
                    el.className = ''
                    el.style.color = ''
                    ref.style.cssText = ''
                    getComputedStyle(el).getPropertyValue('transition-property')
                  }
                }
              }
              return { positives }
            },
            { touch, motion, hover, matrix: subset },
          )
          if (result.detail)
            throw Error(
              (result.hover ? 'CSS-HOVER ' : 'CSS-COMPUTED ') +
                entry +
                ' ' +
                result.detail,
            )
          for (const sample of result.positives) samples.add(sample)
        }
      }
    }
    for (const { theme, density, assertions } of matrix)
      for (const { token, conditions } of assertions) {
        if (conditions.some((c) => c.width > page.viewportSize().width))
          continue
        const sample = [token, theme, density].join(' ')
        assert(samples.has(sample), 'CSS-UNSAMPLED ' + entry + ' ' + sample)
      }
  } finally {
    if (cdp) {
      await cdp
        .send('Emulation.setTouchEmulationEnabled', { enabled: false })
        .catch(() => undefined)
      await cdp.detach().catch(() => undefined)
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  }
}

// Read the actual combinations emitted by the component scanner.
const parts = {
  menu: 'bg-popover',
  popover: 'bg-popover',
  tooltip: 'bg-tooltip',
  dialog: 'data-starting-style:scale-98',
  tabs: 'data-active:after:absolute',
  spinner: 'animate-spin',
  skeleton: 'motion-safe:animate-pulse',
}
const compositions = {}
async function composed(page, styles) {
  await page.setContent(
    '<main data-theme="light" data-density="comfortable"></main>',
  )
  for (const content of styles) await page.addStyleTag({ content })
  try {
    for (const reduce of [false, true]) {
      await page.emulateMedia({
        reducedMotion: reduce ? 'reduce' : 'no-preference',
      })
      const broken = await page.evaluate(
        ({ reduce, compositions, duration, ease, timelineMetrics }) => {
          const scope = document.querySelector('main')
          function mount(part, ...attrs) {
            const el = document.createElement('div')
            el.className = compositions[part]
            for (const attr of attrs) el.setAttribute('data-' + attr, '')
            scope.append(el)
            return el
          }
          const tab = mount('tabs', 'active')
          if (getComputedStyle(tab, '::after').content !== '""')
            return 'content'
          const arc = mount('spinner')
          const animations = arc.getAnimations()
          if (animations.length !== (reduce ? 0 : 1)) return 'spinner'
          if (!reduce) {
            const [spin] = animations
            if (
              spin.playState !== 'running' ||
              spin.animationName !== 'aster-spin'
            )
              return 'spinner'
            spin.currentTime = spin.effect.getTiming().duration / 2
            if (
              Math.abs(new DOMMatrix(getComputedStyle(arc).transform).a + 1) >
              0.01
            )
              return 'spinner'
          }
          const pulseBox = mount('skeleton')
          const pulseAnims = pulseBox.getAnimations()
          if (pulseAnims.length !== (reduce ? 0 : 1)) return 'skeleton'
          if (!reduce) {
            const [pulse] = pulseAnims
            if (
              pulse.playState !== 'running' ||
              pulse.animationName !== 'aster-pulse'
            )
              return 'skeleton'
            pulse.currentTime = pulse.effect.getTiming().duration / 2
            if (getComputedStyle(pulseBox).opacity !== '0.5') return 'skeleton'
          }
          const expected = document.createElement('div')
          scope.append(expected)
          for (const part of ['menu', 'popover', 'tooltip', 'dialog']) {
            for (const enter of [true, false]) {
              const el = mount(part, ...(enter ? ['starting-style'] : []))
              const style = getComputedStyle(el)
              if (style.opacity !== (enter ? '0' : '1'))
                return part + ' opacity'
              if (enter) el.removeAttribute('data-starting-style')
              else el.setAttribute('data-ending-style', '')
              const transitions = el
                .getAnimations()
                .map((a) => a.transitionProperty)
                .sort((a, b) => a.localeCompare(b))
                .join(' ')
              const speed =
                reduce || !enter
                  ? duration.fast
                  : part === 'dialog'
                    ? duration.slow
                    : duration.base
              expected.style.transitionTimingFunction = enter
                ? ease.enter
                : ease.exit
              if (
                transitions !== (reduce ? 'opacity' : 'opacity scale') ||
                (reduce && style.transitionProperty !== 'opacity') ||
                style.transitionDuration !== speed / 1000 + 's' ||
                style.transitionTimingFunction !==
                  getComputedStyle(expected).transitionTimingFunction
              )
                return part + (reduce ? ' reduced' : ' motion')
            }
          }
          const adjacent = mount('tooltip', 'instant', 'starting-style')
          if (getComputedStyle(adjacent).transitionProperty !== 'none')
            return 'instant'
          adjacent.removeAttribute('data-starting-style')
          if (
            adjacent.getAnimations().length ||
            getComputedStyle(adjacent).opacity !== '1'
          )
            return 'instant'
          for (const density of Object.keys(timelineMetrics.rows)) {
            scope.dataset.density = density
            const probes = [
              [
                'timeline-header',
                'data-timeline-header',
                '',
                timelineMetrics.timelineHeader,
              ],
              [
                'timeline-group',
                'data-timeline-group',
                '',
                timelineMetrics.timelineGroup,
              ],
              [
                'timeline-bar-face',
                'data-timeline-bar-face',
                '',
                timelineMetrics.timelineBar[density],
              ],
              [
                'timeline-probe-gap',
                'data-timeline-probe',
                'gap',
                timelineMetrics.timelineBarGap[density],
              ],
              [
                'timeline-probe-pad',
                'data-timeline-probe',
                'pad',
                timelineMetrics.timelineLanePad[density],
              ],
            ]
            for (const [label, attr, attrValue, px, axis = 'height'] of [
              ...probes,
              [
                'timeline-probe-pane-min',
                'data-timeline-probe',
                'pane-min',
                timelineMetrics.timelinePaneMin,
                'width',
              ],
              [
                'timeline-strip',
                'data-timeline-strip',
                '',
                timelineMetrics.timelineStripMin,
                'minHeight',
              ],
              [
                'timeline-load',
                'data-timeline-load',
                '',
                timelineMetrics.timelineLoad,
                'height',
              ],
            ]) {
              const el = document.createElement('div')
              el.setAttribute(attr, attrValue)
              scope.append(el)
              expected.style[axis] = px / 16 + 'rem'
              const actualSize = getComputedStyle(el)[axis]
              const expectedSize = getComputedStyle(expected)[axis]
              el.remove()
              expected.style.cssText = ''
              if (actualSize !== expectedSize) return label + ' ' + density
            }
          }
          scope.dataset.density = 'comfortable'
          for (const theme of ['light', 'dark']) {
            scope.dataset.theme = theme
            const scroller = document.createElement('div')
            scroller.setAttribute('data-aster-scroll', '')
            scope.append(scroller)
            expected.style.scrollbarColor = 'var(--scrollbar-thumb) transparent'
            const actualScroll = getComputedStyle(scroller)
            const actualWidth = actualScroll.scrollbarWidth
            const actualColor = actualScroll.scrollbarColor
            const expectedColor = getComputedStyle(expected).scrollbarColor
            scroller.remove()
            expected.style.scrollbarColor = ''
            if (actualWidth !== 'thin') return 'scrollbar-width ' + theme
            if (actualColor !== expectedColor) return 'scrollbar-color ' + theme
          }
          scope.dataset.theme = 'light'
          scope.replaceChildren()
        },
        {
          reduce,
          compositions,
          duration: inventory.duration,
          ease: inventory.ease,
          timelineMetrics: {
            rows: inventory.rows,
            timelineHeader: inventory.timelineHeader,
            timelineGroup: inventory.timelineGroup,
            timelinePaneMin: inventory.timelinePaneMin,
            timelineStripMin: inventory.timelineStripMin,
            timelineLoad: inventory.timelineLoad,
            timelineBar: inventory.timelineBar,
            timelineBarGap: inventory.timelineBarGap,
            timelineLanePad: inventory.timelineLanePad,
          },
        },
      )
      if (broken) throw Error('CSS-COMPOSED ' + broken)
    }
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  }
}

const web = new Set([...layout].filter((t) => t.startsWith('gap-')))
const stories = new Set(web)
for (const file of sources()) {
  const result = scan(file)
  assert.deepEqual(result.diagnostics, [])
  const part = /^packages\/ui\/src\/([\w-]+)\.tsx$/.exec(file)?.[1]
  if (Object.hasOwn(parts, part)) {
    const match = result.combinations.find(({ row }) =>
      row.includes(parts[part]),
    )
    assert(match, 'CSS-COMPOSED missing ' + part)
    compositions[part] = match.row.join(' ')
  }
  for (const token of result.tokens) {
    stories.add(token)
    if (!file.startsWith('apps/storybook/')) web.add(token)
  }
}
assert.deepEqual(Object.keys(compositions).sort(), Object.keys(parts).sort())
const input = normalizePath(resolve(entryPoint))
let transformed = false
const result = await build({
  configFile: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'omit-token-source',
      enforce: 'pre',
      transform(code, id) {
        if (normalizePath(id) !== input) return
        assert.match(code, source)
        transformed = true
        return code.replace(
          source,
          '@source inline("' +
            samples.join(' ') +
            ' pointer-events-auto invisible motion-safe:translate-y-2 bg-transparent bg-current sm:block md:block lg:block xl:block font-mono h-control-sm h-control-xl size-control-xs duration-base duration-slow delay-intent ease-enter ease-exit animate-spin animate-pulse motion-safe:animate-pulse motion-reduce:animate-none motion-reduce:data-starting-style:scale-100 can-hover:opacity-0 data-popup-open:opacity-100 origin-(--transform-origin) data-highlighted:bg-accent max-w-lg bg-blue-500 text-sm font-bold rounded-2xl shadow-lg ease-in blur-md animate-ping animate-bounce before:inset-0 after:absolute data-open:bg-popover aria-selected:bg-muted has-data-active:bg-muted peer-aria-invalid:border-destructive group-hover:bg-accent group-data-active:text-foreground space-x-2 -space-y-1 data-active:after:-bottom-px hver:bg-accent aftr:absolute aria-invald:border-destructive grup-hover:bg-accent per-data-disabled:opacity-60 hs-data-disabled:cursor-not-allowed motin-reduce:animate-none nonexistent-utility");',
        )
      },
    },
    tailwind(),
  ],
  build: { write: false, rolldownOptions: { input } },
})
assert.ok(transformed)
const css = result.output.filter((o) => o.fileName.endsWith('.css'))
assert.equal(css.length, 1)
const negative = await selectors(css[0].source)
assert.deepEqual(inventory.breakpoint, { md: 720, lg: 960 })
assert.deepEqual(inventory.container, {
  'radio-card': 200,
  'field-list': 560,
  'filter-panel': 480,
  toolbar: 720,
  search: 640,
  sm: 384,
  md: 448,
})
for (const prefix of ['sm', 'md', 'lg', 'xl']) {
  assert.equal(
    css[0].source.includes(prefix + '\\:block'),
    Object.hasOwn(inventory.breakpoint, prefix),
    'CSS-BREAKPOINT ' + prefix + ' use only the shell breakpoints',
  )
}
for (const name of [
  ...samples,
  'pointer-events-auto',
  'invisible',
  'motion-safe:translate-y-2',
  'md:block',
  'lg:block',
  'bg-transparent',
  'bg-current',
  'font-mono',
  'h-control-sm',
  'h-control-xl',
  'size-control-xs',
  'duration-base',
  'duration-slow',
  'delay-intent',
  'ease-enter',
  'ease-exit',
  'animate-spin',
  'animate-pulse',
  'motion-safe:animate-pulse',
  'motion-reduce:animate-none',
  'motion-reduce:data-starting-style:scale-100',
  'can-hover:opacity-0',
  'data-popup-open:opacity-100',
  'origin-(--transform-origin)',
  'data-highlighted:bg-accent',
  'before:inset-0',
  'after:absolute',
  'data-open:bg-popover',
  'aria-selected:bg-muted',
  'has-data-active:bg-muted',
  'peer-aria-invalid:border-destructive',
  'group-hover:bg-accent',
  'group-data-active:text-foreground',
  'space-x-2',
  '-space-y-1',
  'data-active:after:-bottom-px',
])
  assert(negative.has(name), 'CSS-MISSING ' + name)
for (const name of [
  'max-w-lg',
  'bg-blue-500',
  'text-sm',
  'font-bold',
  'rounded-2xl',
  'shadow-lg',
  'ease-in',
  'blur-md',
  'animate-ping',
  'animate-bounce',
  'hver:bg-accent',
  'aftr:absolute',
  'aria-invald:border-destructive',
  'grup-hover:bg-accent',
  'per-data-disabled:opacity-60',
  'hs-data-disabled:cursor-not-allowed',
  'motin-reduce:animate-none',
  'nonexistent-utility',
]) {
  assert(
    !negative.has(name),
    'CSS-DEFAULT ' + name + ' reset the Tailwind namespace',
  )
  assert.throws(() => check(entryPoint, negative, [name]), {
    message: 'CSS-MISSING ' + entryPoint + ' ' + name,
  })
}
assert.throws(() => check(entryPoint, negative, ['gap-8', 'bg-primary']), {
  message: 'CSS-MISSING ' + entryPoint + ' gap-8',
})
console.log('CSS-MISSING gap-8 matched after removal of token source')

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await verifySamples(page, computed, css[0].source)
  await page.route('https://example.test/grid.css', (r) =>
    r.fulfill({ contentType: 'text/css', body: '.grid{display:grid}' }),
  )
  for (const type of ['text/css', 'text/plain']) {
    await page.setContent(
      `<link rel="stylesheet" type="${type}" href="https://example.test/grid.css"><main class="grid"></main>`,
    )
    const display = await page
      .locator('main')
      .evaluate((el) => getComputedStyle(el).display)
    assert.equal(
      display,
      type === 'text/css' ? 'grid' : 'block',
      'CSS-COMPUTED iframe.html ' + type,
    )
  }
  const manifest = json('apps/web/dist/.vite/manifest.json')
  for (const [directory, entry, tokens, chunks] of [
    ['apps/web/dist', 'index.html', web, manifest],
    ['apps/storybook/storybook-static', 'iframe.html', stories],
  ]) {
    const path = directory + '/' + entry
    async function verify(extra = '') {
      const load = (p) =>
        read(directory + '/' + p) + (p.endsWith('.css') ? extra : '')
      const { names, styles } = await linked(entry, load, chunks)
      const all = check(path, names, tokens)
      await computed(page, entry, styles, all)
      await composed(page, styles)
      console.log(path + ': ' + all.size + ' utilities checked')
      return styles
    }
    const styles = await verify()
    await computed(
      page,
      entry,
      [...styles, ':root{font-size:20px}'],
      [
        'text-title',
        'rounded-sm',
        'h-control-md',
        'gap-2',
        'max-w-sm',
        'max-w-md',
        'border',
        'shadow-floating',
      ],
    )
    if (entry === 'iframe.html') {
      await verifyStyles(page, computed, styles, verify, composed)
      await previewLink(page, read(path))
      for (const [token, wrong, state = ''] of [
        ['data-checked:translate-x-3', 'translate:0 0', ' data-checked'],
        ['w-2/3', 'width:50%'],
        ['left-full', 'left:50%'],
        ['collapse', 'visibility:hidden'],
        ['gap-x-2', 'column-gap:1rem'],
        ['gap-y-1', 'row-gap:1rem'],
        ['line-clamp-2', '-webkit-line-clamp:1'],
      ]) {
        await computed(page, entry, styles, [token])
        const override =
          '.' +
          token.replace(':', '\\:').replace('/', '\\/') +
          '{' +
          wrong +
          '}'
        await assert.rejects(
          computed(page, entry, [...styles, override], [token]),
          {
            message:
              'CSS-COMPUTED iframe.html ' +
              token +
              ' light comfortable' +
              state,
          },
        )
      }
    }
  }

  const { head, files, root, invalidLinks, ineffective } = json(
    'tooling/fixtures/css.json',
  )
  const load = (attrs) => (path) => {
    if (!path.endsWith('.html')) return files[path]
    const link =
      attrs === undefined
        ? ''
        : `<link rel="stylesheet" href="./assets/grid.css" ${attrs}>`
    return head + link + '</head></html>'
  }
  const probe = (attrs) => linked('iframe.html', load(attrs))

  const markup = load('')('iframe.html')
  const body = '</head><body>'
  await probe('')
  for (const [tag, offset = 12] of [
    ['<base href="/open/">'],
    ['<BASE href="../">'],
    ['<base target="_parent" />'],
    ['<base target="_blank">', head.length],
    ['<style>.gap-2{gap:0!important}</style>', head.length],
    [body + '<div><STYLE>.a{color:red}</STYLE></div></body>'],
    [
      body +
        '<link rel="stylesheet" media="print" href="./assets/bad.css"></body>',
    ],
    [body + '<LINK rel="stylesheet" disabled href="./assets/bad.css"></body>'],
  ]) {
    const changed = tag.startsWith(body)
      ? markup.replace('</head>', tag)
      : markup.slice(0, offset) + tag + markup.slice(offset)
    const at = changed.search(/<(?:style|base)\b/i)
    const id = /<base/i.test(tag) ? 'CSS-BASE' : 'CSS-STYLE'
    const message =
      at < 0
        ? 'CSS-LINK iframe.html assets/bad.css'
        : `${id} iframe.html 1:${at + 1}`
    await assert.rejects(
      linked('iframe.html', (p) => (p === 'iframe.html' ? changed : files[p])),
      { message },
    )
  }
  const frame = 'iframe.html'
  const grid = (names) => check(frame, names, ['grid'])
  const missing = (names) =>
    assert.throws(() => grid(names), {
      message: 'CSS-MISSING iframe.html grid',
    })
  missing((await probe()).names)
  for (const bad of invalidLinks) {
    grid((await probe('type="text/css"')).names)
    await assert.rejects(probe(bad), {
      message: 'CSS-LINK iframe.html assets/grid.css',
    })
  }
  for (const css of ineffective) {
    grid(await selectors(files['assets/grid.css']))
    missing(await selectors(css))
    await assert.rejects(computed(page, frame, [css], ['grid']), {
      message: 'CSS-COMPUTED iframe.html grid light comfortable',
    })
  }
  const webProbe = (patch) =>
    linked('index.html', load(''), {
      ...root,
      'index.html': { ...root['index.html'], ...patch },
    })
  check('index.html', (await webProbe({})).names, ['grid'])
  await assert.rejects(webProbe({ imports: [] }), (e) =>
    e.message.startsWith('CSS-LINKS index.html'),
  )
  await assert.rejects(webProbe({ file: 'assets/other.js' }), (e) =>
    e.message.startsWith('CSS-SCRIPT index.html'),
  )
} finally {
  await browser.close()
}
