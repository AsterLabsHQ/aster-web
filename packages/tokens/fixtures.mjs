import assert from 'node:assert/strict'
import { resolveTokens, read, resolveThemes } from './resolve.mjs'
import { contrast, pairs, ratio } from './contrast.mjs'
import { buildInventory } from './inventory.mjs'

// Pin the original contract independently of the expandable rule table.
function referencePairs(expanded) {
  const actual = new Set(
    expanded.map(({ fg, bg, minimum }) => `${fg} ${bg} ${minimum}`),
  )
  const baseline = new Set()
  function requirePairs(names, fills, minimum = 4.5) {
    for (const fg of names.split(' '))
      for (const bg of fills.split(' ')) baseline.add(`${fg} ${bg} ${minimum}`)
  }
  const fields = 'background card popover sunken'
  const rows = fields + ' table-row-hover table-row-selected'
  requirePairs(
    'foreground muted-foreground',
    rows + ' sidebar shell muted selected',
  )
  requirePairs('placeholder', fields)
  requirePairs('link selected-foreground', rows + ' selected')
  for (const role of ['destructive', 'warning', 'success', 'info']) {
    requirePairs(role + '-text', rows + ' ' + role + '-subtle')
    requirePairs(role + '-foreground', role)
  }
  requirePairs('primary-foreground', 'primary primary-hover')
  for (const hue of 'gray blue green orange purple teal red yellow'.split(
    ' ',
  )) {
    const fill = 'option-' + hue
    requirePairs(fill + '-text', fill + '-subtle')
    requirePairs('option-foreground', fill)
  }
  for (let n = 1; n <= 6; n++)
    requirePairs(`avatar-${n}-foreground`, `avatar-${n}`)
  requirePairs(
    'type-foreground',
    'type-requirement type-defect type-iteration type-version type-topic type-chart type-home',
    3,
  )
  requirePairs('input faint-foreground', fields, 3)
  requirePairs('ring', fields + ' shell', 3)
  assert.equal(baseline.size, 114)
  for (const fill of ['option-pink', 'option-brown']) {
    requirePairs(fill + '-text', fill + '-subtle')
    requirePairs('option-foreground', fill)
    requirePairs(fill, fields + ' accent', 3)
    requirePairs('ring timeline-critical', fill + '-subtle', 3)
  }
  requirePairs('input', rows, 3)
  requirePairs('popover-foreground', 'popover accent')
  requirePairs('selected-foreground', 'selected-hover')
  requirePairs('selected-foreground', 'border', 3)
  requirePairs('tooltip-foreground', 'tooltip')
  requirePairs('destructive-foreground', 'destructive-hover')
  requirePairs('type-foreground', 'type-task', 3)
  requirePairs(
    'foreground muted-foreground',
    'timeline-nonworking timeline-bar',
  )
  requirePairs(
    'ring',
    'table-row-hover table-row-selected timeline-nonworking timeline-bar',
    3,
  )
  requirePairs(
    'border-strong',
    'card sunken table-row-hover table-row-selected timeline-nonworking timeline-bar',
    3,
  )
  requirePairs('primary', rows + ' selected selected-hover', 3)
  requirePairs(
    'timeline-today timeline-link timeline-critical',
    'card sunken table-row-hover table-row-selected timeline-nonworking timeline-bar',
    3,
  )
  requirePairs('ring', 'muted', 3)
  requirePairs(
    'scrollbar-thumb scrollbar-thumb-hover',
    rows + ' timeline-nonworking timeline-bar',
    3,
  )
  requirePairs('invalid', rows, 3)
  requirePairs('ring invalid', 'selected', 3)
  requirePairs('ring invalid', 'option-yellow-subtle', 3)
  requirePairs('option-yellow-text', 'card', 3)
  requirePairs('foreground destructive-text', 'option-yellow-subtle')
  requirePairs(
    'card-foreground muted-foreground destructive-text warning-text success-text info-text',
    'selected',
  )
  for (const pair of baseline)
    assert.ok(actual.has(pair), 'TOKEN_PAIRS contrast.json:1 restore ' + pair)
}

export function fixtures(palette, themes) {
  const test = (source) => resolveTokens([['fixture.tokens.json', source]])
  const numeric = ($value) => ({ $type: 'number', $value })
  const good = { a: numeric(1), b: numeric('{a}'), c: numeric('{b}') }
  assert.equal(test(good).resolved.get('c'), 1)
  for (const [bad, rule] of [
    [numeric('1'), 'TOKEN_REFERENCE'],
    [numeric('{missing}'), 'TOKEN_REFERENCE'],
    [numeric('{c}'), 'TOKEN_CYCLE'],
    [numeric(false), 'TOKEN_FORMAT'],
    [{ $value: 1 }, 'TOKEN_FORMAT'],
    [
      {
        $type: 'color',
        $value: { colorSpace: 'srgb', components: [1, 2, 0], alpha: 1 },
      },
      'TOKEN_FORMAT',
    ],
    [{ $type: 'dimension', $value: { value: 4, unit: 'pt' } }, 'TOKEN_FORMAT'],
    [{ $type: 'shadow', $value: [null] }, 'TOKEN_FORMAT'],
    [{ $type: 'duration', $value: '{d}' }, 'TOKEN_FORMAT'],
  ]) {
    assert.throws(
      () => test({ ...good, a: bad, d: numeric(2) }),
      (e) =>
        typeof rule === 'string' &&
        e.message.startsWith(rule + ' fixture.tokens.json:1 a'),
    )
  }
  const resolver = read('theme.resolver.json')
  assert.throws(
    () =>
      resolveThemes(resolver, (file) => {
        const source = read(file)
        if (file === 'semantic.dark.tokens.json')
          source.semantic.color.extra = source.semantic.color.card
        return source
      }),
    (e) =>
      e.message.startsWith(
        'TOKEN_RESOLVER theme.resolver.json:1 match theme keys and types',
      ),
  )
  resolver.resolutionOrder[1].default = 'missing'
  assert.throws(
    () => resolveThemes(resolver),
    (e) => e.message.startsWith('TOKEN_RESOLVER theme.resolver.json:1'),
  )
  const mutateComponent = (mutate) =>
    buildInventory(
      resolveThemes(read('theme.resolver.json'), (file) => {
        const source = read(file)
        if (file === 'component.tokens.json') mutate(source.component)
        return source
      }),
    )
  // Missing density key
  assert.throws(
    () =>
      mutateComponent((component) => {
        delete component['timeline-bar'].compact
      }),
    /TOKEN_FORMAT component\.timeline-bar match exact density keys/,
  )
  // Extra / misspelled density key (e.g. compact -> compcat)
  assert.throws(
    () =>
      mutateComponent((component) => {
        component['timeline-bar'].compcat = component['timeline-bar'].compact
        delete component['timeline-bar'].compact
      }),
    /TOKEN_FORMAT component\.timeline-bar match exact density keys/,
  )
  assert.throws(
    () =>
      mutateComponent((component) => {
        component['timeline-bar'].cozy = {
          $type: 'dimension',
          $value: { value: 32, unit: 'px' },
        }
      }),
    /TOKEN_FORMAT component\.timeline-bar match exact density keys/,
  )
  // Zero and negative dimensions
  assert.throws(
    () =>
      mutateComponent((component) => {
        component['timeline-bar'].compact.$value.value = 0
      }),
    /TOKEN_FORMAT component\.timeline-bar\.compact supply a positive dimension/,
  )
  assert.throws(
    () =>
      mutateComponent((component) => {
        component['timeline-header'].$value.value = 0
      }),
    /TOKEN_FORMAT component\.timeline-header supply a positive dimension/,
  )
  assert.throws(
    () =>
      mutateComponent((component) => {
        component['timeline-pane-min'].$value.value = 0
      }),
    /TOKEN_FORMAT component\.timeline-pane-min supply a positive dimension/,
  )
  assert.throws(
    () =>
      mutateComponent((component) => {
        component['timeline-strip-min'].$value.value = 0
      }),
    /TOKEN_FORMAT component\.timeline-strip-min supply a positive dimension/,
  )
  assert.throws(
    () =>
      mutateComponent((component) => {
        component['timeline-load'].$value.value = 0
      }),
    /TOKEN_FORMAT component\.timeline-load supply a positive dimension/,
  )
  const mutateSemantic = (mutate) =>
    buildInventory(
      resolveThemes(read('theme.resolver.json'), (file) => {
        const source = read(file)
        if (file === 'semantic.tokens.json') mutate(source.semantic)
        return source
      }),
    )
  assert.throws(
    () =>
      mutateSemantic((semantic) => {
        semantic.delay.intent.$value.value = 0
      }),
    /TOKEN_FORMAT semantic\.delay\.intent supply a positive duration/,
  )
  assert.throws(
    () =>
      mutateSemantic((semantic) => {
        semantic.animation.pulse.$value.value = 0
      }),
    /TOKEN_FORMAT semantic\.animation\.pulse supply a positive duration/,
  )
  assert.throws(
    () =>
      mutateComponent((component) => {
        component['timeline-lane-pad'].compact.$value.value = -2
      }),
    /TOKEN_FORMAT component\.timeline-lane-pad\.compact supply a positive dimension/,
  )
  const config = read('contrast.json')
  const expanded = pairs(palette, config)
  referencePairs(expanded)
  // Reuse the stricter text threshold where a foreground also draws a control.
  assert.deepEqual(Object.keys(config.control.states), [
    'checkboxCheckedOrMixed',
    'checkboxGlyph',
    'menuCheck',
    'solidTagFocus',
    'iconButtonPressed',
    'sectionTabIndicator',
    'segmentedTabFocus',
    'timelineBarText',
    'timelineBarMuted',
    'timelineNonworkingMuted',
    'timelineTodayLine',
    'workflowActive',
    'workflowSelected',
    'agentQuestionFocus',
    'agentStepActive',
    'agentStepWaiting',
    'agentQuestionInvalid',
    'timelineHandle',
    'timelineLink',
    'timelineCritical',
    'timelineFocusIndicator',
    'timelineDiamondOutline',
    'timelineMarkOutline',
    'timelineMarkFocus',
    'scrollbarThumb',
    'scrollbarThumbHover',
    'gridRangeOutline',
    'boardSelection',
    'openedItem',
    'boardBorder',
    'boardFocus',
    'gridEditingOutline',
    'gridInvalidOutline',
    'gridPendingDot',
  ])
  assert.deepEqual(config.control.on.invalid, [
    'fields',
    'rows',
    'selected',
    'option-yellow-subtle',
  ])
  const light = themes.indexOf('light')
  assert.ok(
    ratio(palette.primary[light], palette.selected[light]) >=
      config.control.minimum,
  )
  assert.deepEqual(config.control.states.gridRangeOutline, [
    'ring',
    'card',
    'rows',
    'selected',
  ])
  for (const [state, foreground] of [
    ['gridEditingOutline', 'ring'],
    ['gridInvalidOutline', 'invalid'],
    ['gridPendingDot', 'info-text'],
  ]) {
    assert.deepEqual(config.control.states[state], [
      foreground,
      'fields',
      'rows',
      ...(state === 'gridEditingOutline' ? [] : ['selected']),
    ])
  }
  assert.deepEqual(config.control.states.sectionTabIndicator, [
    'selected-foreground',
    'popover',
    'border',
  ])
  for (const [fg, ...groups] of Object.values(config.control.states)) {
    for (const bg of groups.flatMap(
      (group) => config.surfaces[group] ?? [group],
    )) {
      const pair = expanded.find((rule) => rule.fg === fg && rule.bg === bg)
      assert.ok(pair, 'TOKEN_PAIRS contrast.json:1 restore ' + fg + ' on ' + bg)
      for (const [index, theme] of themes.entries()) {
        const muted = {
          ...palette,
          [fg]: palette[fg].with(index, palette[bg][index]),
        }
        assert.throws(
          () => contrast(muted, themes, [pair]),
          (e) =>
            e.message.startsWith(
              'TOKEN_CONTRAST contrast.json:1 ' +
                theme +
                ' ' +
                fg +
                ' on ' +
                bg +
                ' 1.0000',
            ),
        )
      }
    }
  }
  assert.throws(
    () =>
      referencePairs(
        expanded.map((pair) =>
          pair.fg === 'placeholder' && pair.bg === 'background'
            ? { ...pair, bg: 'sidebar' }
            : pair,
        ),
      ),
    /TOKEN_PAIRS contrast.json:1 restore placeholder background 4\.5/,
  )
  config.text.minimum = 3
  assert.throws(
    () => pairs(palette, config),
    (e) => e.message.startsWith('TOKEN_PAIRS contrast.json:1'),
  )
  const same = (role, base, index) =>
    contrast(
      { ...palette, [role]: palette[role].with(index, palette[base][index]) },
      themes,
    )
  for (const base of ['card', 'selected']) {
    assert.throws(
      () =>
        contrast(
          { ...palette, 'card-foreground': palette[base] },
          themes,
          expanded.filter(
            (pair) => pair.fg === 'card-foreground' && pair.bg === base,
          ),
        ),
      {
        message:
          'TOKEN_CONTRAST contrast.json:1 light card-foreground on ' +
          base +
          ' 1.0000 < 4.5 adjust the token values',
      },
    )
  }
  for (const [index, theme] of themes.entries()) {
    assert.throws(() => same('secondary-hover', 'secondary', index), {
      message: `TOKEN_HOVER contrast.json:1 ${theme} distinguish secondary-hover from secondary`,
    })
    assert.throws(
      () => same('scrollbar-thumb-hover', 'scrollbar-thumb', index),
      {
        message: `TOKEN_HOVER contrast.json:1 ${theme} distinguish scrollbar-thumb-hover from scrollbar-thumb`,
      },
    )
  }
  const check = (fg) =>
    contrast(
      { label: [fg], paper: ['#ffffff'] },
      ['light'],
      [{ fg: 'label', bg: 'paper', minimum: 4.5 }],
    )
  assert.equal(check('#000000')[0][2], '21.0000')
  assert.equal(ratio('#00000080', '#ffffff'), ratio('#7f7f7f', '#ffffff'))
  assert.throws(() => check('#00000000'), {
    message:
      'TOKEN_CONTRAST contrast.json:1 light label on paper 1.0000 < 4.5 adjust the token values',
  })
}
