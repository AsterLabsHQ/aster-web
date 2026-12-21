import assert from 'node:assert/strict'

import { geometry } from '../../tooling/check-ui-policy/values.mjs'

const mutationValues = {
  w: 'width',
  'min-w': 'min-width',
  'min-h': 'min-height',
  h: 'height',
  'max-w': 'max-width',
  'max-h': 'max-height',
  start: 'inset-inline-start',
  'translate-x': 'translate',
  'translate-y': 'translate',
  size: 'width',
  origin: 'transform-origin',
}
const incorrect = new Map([
  ...[...geometry].flatMap(([variable, families]) =>
    families.map((family) => [
      family + '-(' + variable + ')',
      mutationValues[family] + ':2px',
    ]),
  ),
  ...['overflow', 'overflow-x', 'overflow-y'].map((k) => [
    k + '-auto',
    k + ':visible',
  ]),
  ...['p', 'm'].flatMap((k) =>
    ['s', 'e'].map((side) => [
      k + side + '-5',
      (k === 'p' ? 'padding' : 'margin') +
        '-inline-' +
        (side === 's' ? 'start' : 'end') +
        ':1px',
    ]),
  ),
  ['outline-none', 'outline-style:solid'],
  ['outline-2', 'outline-width:1px'],
  ['-outline-offset-2', 'outline-offset:0'],
  ['-outline-offset-3', 'outline-offset:-2px'],
  ['min-h-control-md', 'min-height:1px'],
  ['min-h-control-sm', 'min-height:1px'],
  ['outline-primary', 'outline-color:red'],
  ['outline-ring', 'outline-color:red'],
  ['outline-invalid', 'outline-color:red'],
  ['cursor-col-resize', 'cursor:crosshair'],
  ['resize', 'resize:none'],
  ['cursor-text', 'cursor:default'],
  ['justify-end', 'justify-content:center'],
  ['items-stretch', 'align-items:center'],
  ['text-end', 'text-align:start'],
  ['grow', 'flex-grow:0'],
  ['min-w-max', 'min-width:1px'],
  ['max-w-max', 'max-width:1px'],
  ['overflow-x-clip', 'overflow-x:visible'],
  ['overflow-y-visible', 'overflow-y:hidden'],
  ['overflow-x-hidden', 'overflow-x:visible'],
  ['overflow-y-hidden', 'overflow-y:visible'],
  ['overscroll-contain', 'overscroll-behavior:auto'],
  ['isolate', 'isolation:auto'],
  ['pointer-events-none', 'pointer-events:auto'],
  ['touch-none', 'touch-action:auto'],
  ['rotate-45', 'rotate:0deg'],
  ['rotate-90', 'rotate:0deg'],
  ['rotate-180', 'rotate:0deg'],
  ['opacity-0', 'opacity:1'],
  ['opacity-100', 'opacity:0'],
  ['delay-intent', 'transition-delay:0s'],
  ['animate-pulse', 'animation-name:none'],
  ['transition-transform', 'transition-property:opacity'],
  ['transition-[opacity,scale]', 'transition-property:opacity'],
  ['transition-[translate,width]', 'transition-property:width'],
  ['text-center', 'text-align:left'],
  ['h-full', 'height:1px'],
  ['min-h-0', 'min-height:1px'],
  ['min-h-full', 'min-height:1px'],
  ['whitespace-nowrap', 'white-space:normal'],
  ['border-x', 'border-inline-width:2px'],
  ['border-l-3', 'border-left-width:1px'],
])
const states = [
  'focus',
  'focus-visible',
  'checked',
  'disabled',
  'indeterminate',
  'invalid',
  'peer-checked',
  'motion-safe',
  'motion-reduce:hover',
  'can-hover',
  'data-popup-open',
  'group-data-active',
  'data-open:focus',
]
export const samples = [
  ...incorrect.keys(),
  ...states.map((name) => name + ':opacity-60'),
]
export async function verifySamples(page, computed, css) {
  const verify = (tokens, rule = '') =>
    computed(page, 'fixture', [css, rule].filter(Boolean), tokens)
  await verify(samples)
  for (const [token, wrong] of incorrect) {
    const selector = token.replace(/[()[\],]/g, '\\$&')
    await assert.rejects(
      verify([token], '.' + selector + '{' + wrong + '!important}'),
      {
        message: 'CSS-COMPUTED fixture ' + token + ' light comfortable',
      },
    )
  }
  for (const [state, rule, detail] of [
    [
      'focus',
      String.raw`.focus\:opacity-60:focus{opacity:1!important}`,
      'focus',
    ],
    [
      'data-open:focus',
      String.raw`.data-open\:focus\:opacity-60:focus{opacity:.6}`,
      '',
    ],
    [
      'motion-safe',
      String.raw`@media(prefers-reduced-motion:no-preference){.motion-safe\:opacity-60{opacity:1!important}}`,
      'motion-safe',
    ],
    ['motion-safe', String.raw`.motion-safe\:opacity-60{opacity:.6}`, ''],
    [
      'can-hover',
      String.raw`@media(hover:hover) and (pointer:fine){.can-hover\:opacity-60{opacity:1!important}}`,
      'can-hover',
    ],
    ['can-hover', String.raw`.can-hover\:opacity-60{opacity:.6}`, ''],
    [
      'data-popup-open',
      String.raw`.data-popup-open\:opacity-60[data-popup-open]{opacity:1!important}`,
      'data-popup-open',
    ],
    [
      'data-popup-open',
      String.raw`.data-popup-open\:opacity-60{opacity:.6}`,
      '',
    ],
    [
      'group-data-active',
      String.raw`:is(:where(.group)[data-active] .group-data-active\:opacity-60){opacity:1!important}`,
      'group-data-active',
    ],
    [
      'motion-reduce:hover',
      String.raw`@media(prefers-reduced-motion:reduce){.motion-reduce\:hover\:opacity-60:hover{opacity:1!important}}`,
      'motion-reduce hover',
    ],
    [
      'motion-safe',
      String.raw`@media(prefers-reduced-motion:no-preference){.motion-safe\:opacity-60{opacity:1!important}}`,
      'motion-safe',
    ],
    ['motion-safe', String.raw`.motion-safe\:opacity-60{opacity:.6}`, ''],
    [
      'can-hover',
      String.raw`@media(hover:hover) and (pointer:fine){.can-hover\:opacity-60{opacity:1!important}}`,
      'can-hover',
    ],
    ['can-hover', String.raw`.can-hover\:opacity-60{opacity:.6}`, ''],
    [
      'data-popup-open',
      String.raw`.data-popup-open\:opacity-60[data-popup-open]{opacity:1!important}`,
      'data-popup-open',
    ],
    [
      'data-popup-open',
      String.raw`.data-popup-open\:opacity-60{opacity:.6}`,
      '',
    ],
    [
      'group-data-active',
      String.raw`:is(:where(.group)[data-active] .group-data-active\:opacity-60){opacity:1!important}`,
      'group-data-active',
    ],
    [
      'motion-reduce:hover',
      String.raw`.motion-reduce\:hover\:opacity-60:hover{opacity:.6}`,
      '',
    ],
  ]) {
    const token = state + ':opacity-60'
    const id = state
      .split(':')
      .some((part) => part === 'hover' || part === 'group-hover')
      ? 'CSS-HOVER'
      : 'CSS-COMPUTED'
    await assert.rejects(verify([token], rule), {
      message: [id, 'fixture', token, 'light', 'comfortable', detail]
        .join(' ')
        .trim(),
    })
  }
}

export async function verifyStyles(
  page,
  computed,
  styles,
  verifyLinked,
  composed,
) {
  for (const [detail, rule] of [
    ['spinner', '@keyframes aster-spin{to{transform:rotate(0deg)}}'],
    ['skeleton', '@keyframes aster-pulse{50%{opacity:1}}'],
    [
      'skeleton',
      String.raw`@media(prefers-reduced-motion:no-preference){.motion-safe\:animate-pulse{animation-name:pulse!important}}`,
    ],
    ['content', '[data-active]::after{content:none!important}'],
    [
      'menu reduced',
      String.raw`@media(prefers-reduced-motion:reduce){.transition-\[opacity\,scale\].duration-base{transition-property:all!important}}`,
    ],
    ['instant', '[data-instant]{transition-property:opacity!important}'],
    [
      'timeline-header comfortable',
      '[data-timeline-header]{height:1px!important}',
    ],
    [
      'timeline-group comfortable',
      '[data-timeline-group]{height:1px!important}',
    ],
    [
      'timeline-bar-face comfortable',
      '[data-timeline-bar-face]{height:1px!important}',
    ],
    [
      'timeline-bar-face compact',
      '[data-density="compact"] [data-timeline-bar-face]{height:1px!important}',
    ],
    [
      'timeline-probe-gap comfortable',
      '[data-timeline-probe="gap"]{height:1px!important}',
    ],
    [
      'timeline-probe-pad compact',
      '[data-density="compact"] [data-timeline-probe="pad"]{height:1px!important}',
    ],
    [
      'timeline-probe-pane-min comfortable',
      '[data-timeline-probe="pane-min"]{width:1px!important}',
    ],
    [
      'timeline-strip comfortable',
      '[data-timeline-strip]{min-height:0!important}',
    ],
    [
      'scrollbar-width light',
      '[data-aster-scroll]{scrollbar-width:auto!important}',
    ],
    [
      'scrollbar-color dark',
      '[data-theme="dark"] [data-aster-scroll]{scrollbar-color:red transparent!important}',
    ],
  ]) {
    await assert.rejects(composed(page, [...styles, rule]), {
      message: 'CSS-COMPOSED ' + detail,
    })
  }
  const entry = 'iframe.html'
  await verifyLinked('.sb-preview{opacity:.7}.opacity-60{opacity:.6}')
  await assert.rejects(verifyLinked('.opacity-70{opacity:.7}'), {
    message: 'CSS-UNCOVERED iframe.html opacity-70',
  })
  const verify = (css, names) => computed(page, entry, css, names)
  for (const state of ['md', 'lg', 'peer-focus-visible']) {
    const token = state + ':block'
    const rule = new RegExp('(\\.' + state + '\\\\:block[^{]*\\{)display:block')
    const broken = styles.map((css) => css.replace(rule, '$1opacity:1'))
    await verify(styles, [token])
    await assert.rejects(verify(broken, [token]), {
      message: `CSS-COMPUTED ${entry} ${token} light comfortable ${state}`,
    })
  }
  for (const [key, width, display] of [
    ['md', 720, 'grid'],
    ['lg', 960, 'flex'],
  ]) {
    const token = key + ':' + display
    const selector = `.${key}\\:${display}`
    const rule = (min) =>
      `@media (width >= ${min}){${selector}{display:${display}}}`
    await verify([...styles, rule(width / 16 + 'rem')], [token])
    for (const delta of [-1, 1]) {
      const broken = selector + '{display:block}' + rule(width + delta + 'px')
      const active = delta > 0 ? ' ' + key : ''
      await assert.rejects(verify([...styles, broken], [token]), {
        message: `CSS-COMPUTED ${entry} ${token} light comfortable${active}`,
      })
    }
  }
  await assert.rejects(
    verify([...styles, '.missing{display:none}'], ['missing']),
    { message: 'CSS-UNCOVERED iframe.html missing' },
  )
  for (const invalid of [
    'active:opacity-60',
    'group-checked:opacity-60',
    'disabled:focus:opacity-60',
    'hver:bg-accent',
    'aftr:absolute',
    'aria-invald:border-destructive',
    'grup-hover:bg-accent',
    'per-data-disabled:opacity-60',
    'hs-data-disabled:cursor-not-allowed',
    'motin-reduce:animate-none',
    'nonexistent-utility',
  ]) {
    await assert.rejects(verify(styles, [invalid]), {
      message: `CSS-UNCOVERED ${entry} ${invalid}`,
    })
  }
  for (const [token, value] of [
    ['gap-2', 'var(--missing)'],
    ['gap-2', '8'],
    ['gap-4', '2px'],
    ['gap-6', 'normal'],
    ['gap-8', '10px'],
  ]) {
    const broken = styles.map((s) =>
      s.replace(
        new RegExp('\\.' + token + '\\{[^}]*\\}'),
        '.' + token + '{gap:' + value + '}',
      ),
    )
    await assert.rejects(verify(broken, [token]), {
      message: 'CSS-COMPUTED iframe.html ' + token + ' light comfortable',
    })
  }

  await assert.rejects(
    verify([...styles, ':root{font-size:20px}.gap-2{gap:8px}'], ['gap-2']),
    { message: 'CSS-COMPUTED iframe.html gap-2 light comfortable' },
  )
  const extra = [
    String.raw`.data-checked\:bg-primary[data-checked]{background-color:var(--primary)}`,
    String.raw`.data-indeterminate\:border-primary[data-indeterminate]{border-color:var(--primary)}`,
    String.raw`.peer-data-disabled\:opacity-60:is(:where(.peer)[data-disabled]~*){opacity:.6}`,
    String.raw`.has-data-disabled\:cursor-not-allowed:has([data-disabled]){cursor:not-allowed}`,
    '.py-2{padding-block:.5rem}',
    '.mt-4{margin-top:1rem}',
    '.justify-between{justify-content:space-between}',
    '.min-w-0{min-width:0}',
    String.raw`.before\:inset-0:before{content:var(--tw-content);inset:0}`,
    String.raw`.aria-selected\:bg-muted[aria-selected=true]{background-color:var(--muted)}`,
    String.raw`:is(:where(.group)[data-active] .group-data-active\:text-foreground){color:var(--foreground)}`,
    String.raw`@media (hover:hover){:is(:where(.group):hover .group-hover\:bg-accent){background-color:var(--accent)}}`,
    String.raw`:where(.space-x-2>:not(:last-child)){margin-inline-end:.5rem}`,
  ].join('')
  await verify(
    [...styles, extra],
    [
      'py-2',
      'mt-4',
      'justify-between',
      'min-w-0',
      'before:inset-0',
      'aria-selected:bg-muted',
      'group-data-active:text-foreground',
      'group-hover:bg-accent',
      'space-x-2',
    ],
  )
  for (const [token, rule, scope = 'light comfortable'] of [
    ['flex', '.flex{display:block}'],
    ['sr-only', '.sr-only{clip-path:none}'],
    ['transition-colors', '.transition-colors{transition-property:opacity}'],
    ['transition-colors', '.transition-colors{transition-duration:1s}'],
    ['transition-opacity', '.transition-opacity{transition-property:all}'],
    [
      'placeholder:text-placeholder',
      String.raw`.placeholder\:text-placeholder::placeholder{color:red!important}`,
    ],
    ['text-title', '.text-title{font-size:1px}'],
    ['h-control-md', '.h-control-md{height:1px}'],
    ['z-dialog', '.z-dialog{z-index:1}'],
    ['duration-fast', '.duration-fast{transition-duration:2s}'],
    ['shadow-floating', '.shadow-floating{box-shadow:none}'],
    ['flex-col', '.flex-col{flex-direction:row}'],
    ['py-2', '.py-2{padding-block:1px}'],
    ['mt-4', '.mt-4{margin-top:0}'],
    [
      'data-disabled:opacity-60',
      String.raw`.data-disabled\:opacity-60[data-disabled]{opacity:1}`,
      'light comfortable data-disabled',
    ],
    [
      'data-active:bg-muted',
      String.raw`.data-active\:bg-muted[data-active]{background-color:red!important}`,
      'light comfortable data-active',
    ],
    [
      'data-active:bg-muted',
      String.raw`.data-active\:bg-muted{background-color:var(--muted)}`,
      'light comfortable',
    ],
    [
      'data-checked:bg-primary',
      String.raw`.data-checked\:bg-primary[data-checked]{background-color:red!important}`,
      'light comfortable data-checked',
    ],
    [
      'data-indeterminate:border-primary',
      String.raw`.data-indeterminate\:border-primary[data-indeterminate]{border-color:red!important}`,
      'light comfortable data-indeterminate',
    ],
    [
      'aria-invalid:border-invalid',
      String.raw`.aria-invalid\:border-invalid[aria-invalid=true]{border-color:red!important}`,
      'light comfortable aria-invalid',
    ],
    [
      'aria-selected:bg-muted',
      String.raw`.aria-selected\:bg-muted[aria-selected=true]{background-color:red!important}`,
      'light comfortable aria-selected',
    ],
    [
      'after:absolute',
      String.raw`.after\:absolute:after{position:static!important}`,
    ],
    [
      'before:inset-0',
      String.raw`.before\:inset-0:before{inset:4px!important}`,
    ],
    [
      'data-active:after:bg-selected-foreground',
      String.raw`.data-active\:after\:bg-selected-foreground[data-active]:after{background-color:red!important}`,
      'light comfortable data-active',
    ],
    [
      'data-active:after:-bottom-px',
      String.raw`.data-active\:after\:-bottom-px[data-active]:after{bottom:4px!important}`,
      'light comfortable data-active',
    ],
    [
      'has-data-disabled:cursor-not-allowed',
      String.raw`.has-data-disabled\:cursor-not-allowed:has([data-disabled]){cursor:pointer!important}`,
      'light comfortable has-data-disabled',
    ],
    [
      'peer-data-disabled:opacity-60',
      String.raw`:is(:where(.peer)[data-disabled]~.peer-data-disabled\:opacity-60){opacity:1!important}`,
      'light comfortable peer-data-disabled',
    ],
    [
      'group-data-active:text-foreground',
      String.raw`:is(:where(.group)[data-active] .group-data-active\:text-foreground){color:red!important}`,
      'light comfortable group-data-active',
    ],
    [
      'group-hover:bg-accent',
      String.raw`@media (hover:hover){:is(:where(.group):hover .group-hover\:bg-accent){background-color:transparent!important}}`,
      'light comfortable group-hover',
    ],
    [
      '-space-x-1',
      String.raw`:where(.-space-x-1>:not(:last-child)){margin-inline-end:0!important}`,
    ],
    [
      'space-x-2',
      String.raw`:where(.space-x-2>:not(:last-child)){margin-inline-end:0!important}`,
    ],
    ['animate-spin', '.animate-spin{animation:none!important}'],
    [
      'motion-reduce:animate-none',
      String.raw`@media (prefers-reduced-motion:reduce){.motion-reduce\:animate-none{animation:aster-spin 1s linear infinite!important}}`,
      'light comfortable motion-reduce',
    ],
    [
      'motion-reduce:data-starting-style:scale-100',
      String.raw`@media (prefers-reduced-motion:reduce){.motion-reduce\:data-starting-style\:scale-100[data-starting-style]{scale:50% 50%!important}}`,
      'light comfortable motion-reduce data-starting-style',
    ],
    [
      'origin-(--transform-origin)',
      String.raw`.origin-\(--transform-origin\){transform-origin:0 0!important}`,
    ],
    ['size-control-sm', '.size-control-sm{width:1px!important}'],
    ['border-t-current', '.border-t-current{border-top-color:red!important}'],
    [
      'hover:bg-primary-hover',
      String.raw`.hover\:bg-primary-hover:hover{background:transparent!important}`,
      'light comfortable hover',
    ],
    [
      '--background',
      '[data-theme=dark]{--background:#123!important}',
      'dark comfortable',
    ],
    ['bg-primary', '.bg-primary{background:red!important}'],
    ['bg-primary', '[data-density=comfortable] .bg-primary{background:red}'],
    [
      'size-(--row-h)',
      String.raw`[data-density=compact] .size-\(--row-h\){height:auto!important}`,
      'light compact',
    ],
    ['gap-2', '[data-density=compact] .gap-2{gap:1px}', 'light compact'],
    [
      'gap-6',
      '[data-theme=dark][data-density=comfortable] .gap-6{gap:0}',
      'dark comfortable',
    ],
    ...['top', 'right', 'bottom', 'left'].map((side) => [
      'border-input',
      '.border-input{border-' + side + '-color:red}',
    ]),
  ]) {
    const names = token.startsWith('--') ? [] : [token]
    const id =
      token.startsWith('hover:') || /^(?:group|peer|has)-hover:/.test(token)
        ? 'CSS-HOVER'
        : 'CSS-COMPUTED'
    await assert.rejects(verify([...styles, extra, rule], names), {
      message: `${id} ${entry} ${token} ${scope}`,
    })
  }
}

export async function previewLink(page, body) {
  const url = 'https://example.test/iframe.html'
  await page.route(url, (route) =>
    route.fulfill({
      body,
      contentType: 'text/html',
      headers: { 'Content-Security-Policy': "default-src 'none'" },
    }),
  )
  await page.setContent(`<iframe src="${url}"></iframe>`)
  const frame = page.frame({ url })
  await frame.evaluate(() => {
    const link = document.body.appendChild(document.createElement('a'))
    link.href = '#sample'
    link.click()
  })
  assert.equal(frame.url(), url + '#sample')
}
