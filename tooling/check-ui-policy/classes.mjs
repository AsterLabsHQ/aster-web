import { posix } from 'node:path'
import { fields, propertyBinding, scope, unwrap } from '../conflicts/scope.mjs'
import { json, parse, read, visit } from '../deps/source.mjs'
import {
  actionAttribute,
  reducedMotionRule,
  remedies,
  utilityRule,
} from './values.mjs'

// Nothing moves in the parts of the table, the board, the chart and the calendar, except in these.
const dataSurface =
  /^packages\/ui\/src\/(?:board|calendar|grid|timeline)-[a-z-]+\.tsx$/
const dataSurfaceMotion = new Map([
  ['packages/ui/src/board-move-menu.tsx', new Set(['MoveMenu'])],
  ['packages/ui/src/board-return.tsx', new Set(['BoardReturn'])],
  ['packages/ui/src/grid-controls.tsx', new Set(['GridToggle'])],
  ['packages/ui/src/grid-editor.tsx', new Set(['GridTextMessagePopup'])],
  ['packages/ui/src/grid-labels.tsx', new Set(['GridHeaderLabel'])],
  ['packages/ui/src/grid-picker.tsx', new Set(['GridPicker'])],
  [
    'packages/ui/src/timeline-card.tsx',
    new Set(['TimelineCardPopup', 'TimelineDisclosurePopup']),
  ],
  ['packages/ui/src/timeline-links.tsx', new Set(['DependencyPath'])],
])

export function isDataSurfaceBanned(file, node, parentOf) {
  if (!dataSurface.test(file)) return false
  const exempt = dataSurfaceMotion.get(file)
  for (let cur = node; cur; cur = parentOf(cur)) {
    const p = parentOf(cur)
    if (
      cur.type === 'FunctionDeclaration' &&
      (p?.type === 'Program' || p?.type === 'ExportNamedDeclaration') &&
      cur.id?.name &&
      exempt?.has(cur.id.name)
    )
      return false
  }
  return true
}

const layoutEntries = ['Stack', 'Inline', 'Grid', 'Box']
const uiHelpers = ['cn', ...layoutEntries]
export function verifyExports(text) {
  const entry = 'packages/ui/src/index.ts'
  const api = json('packages/ui/package.json').exports
  if (api['.'] !== './src/index.ts' || api['./cn'] !== './src/cn.ts')
    throw Error('UI-EXPORT packages/ui/package.json')
  const { program } = parse(entry, text)
  for (const name of uiHelpers) {
    const from = name === 'cn' ? './cn' : './layout'
    const declarations = program.body.filter(
      (n) =>
        n.type === 'ExportNamedDeclaration' &&
        n.source?.value === from &&
        n.exportKind !== 'type' &&
        n.specifiers.some(
          (s) =>
            s.local?.name === name &&
            s.exported.name === name &&
            s.exportKind !== 'type',
        ),
    )
    if (declarations.length !== 1)
      throw Error('UI-EXPORT ' + entry + ' ' + name)
  }
}

const { spacing } = json('packages/tokens/src/tokens.json')
if (
  !spacing?.length ||
  !spacing.every(
    (n) => typeof n === 'number' && n > 0 && Number.isSafeInteger(n * 2),
  )
)
  throw Error('Invalid layout token source')
export const layout = new Set([
  ...spacing.map((n) => 'gap-' + n),
  'flex',
  'grid',
  'flex-col',
  'flex-wrap',
  'items-center',
  'justify-between',
  'min-w-0',
  'w-full',
])
const product = (a, b) => {
  if (a.length * b.length > 256) throw Error('UI-BUDGET')
  return a.flatMap((left) => b.map((right) => [...left, ...right]))
}
const combine = (parts) => parts.reduce(product, [[]])
function reject(id = 'UI-DYNAMIC') {
  throw Error(id)
}

const object = (n) => fields(n) ?? reject()

const actionName = (name) =>
  /^(?:a|button|link|anchor|trigger|close)$|(?:Button|Link|Anchor|Trigger|Close)$/.test(
    name,
  )

function isAction(element, lookup, spread) {
  const { name } = element
  const tag = lookup(name)?.value ?? name.property?.name ?? name.name
  if (actionName(tag)) return true
  return element.attributes.some((attr) => {
    const props =
      attr.type === 'JSXSpreadAttribute'
        ? (fields(spread(attr.argument)) ?? [])
        : [[attr.name.name, attr.value?.expression ?? attr.value]]
    return [...props].some(([key, value]) =>
      actionAttribute(tag, key, lookup(value)?.value ?? unwrap(value)?.value),
    )
  })
}

export function classes(
  { program, file, report },
  {
    binding,
    declaration,
    direct,
    parent: parentOf,
    constant: lookup,
    spread,
    imported: resolve,
  },
) {
  const internal = file.startsWith('packages/ui/')
  const helpers = new Map([
    ['@aster/ui', uiHelpers],
    ['@aster/ui/cn', ['cn']],
  ])
  if (posix.dirname(file) === 'packages/ui/src') helpers.set('./cn', ['cn'])
  if (internal) helpers.set('class-variance-authority', ['cva'])
  const imported = (n) => resolve(n, helpers)
  const variants = new Map()
  const combinations = []
  const shared = [
    ['./form-control', 'credentialBox', 'tsx', ['entry-parts']],
    [
      './form-control',
      'controlBox',
      'tsx',
      [
        'controls',
        'textarea',
        'select',
        'search-select',
        'search-field',
        'date-range-field',
      ],
    ],
    [
      './popup-surface',
      'popupSurface',
      'ts',
      [
        'menu',
        'select',
        'search-select',
        'popover',
        'board-move-menu',
        'composer-parts',
        'space-switcher',
      ],
    ],
    [
      './controls',
      'button',
      'tsx',
      ['counted-toggle', 'dialog', 'filter-toolbar', 'node-card'],
    ],
  ]
  for (const [from, name, ext, consumers] of shared) {
    if (
      !consumers.some((owner) => file === 'packages/ui/src/' + owner + '.tsx')
    )
      continue
    const path = 'packages/ui/src/' + from.slice(2) + '.' + ext
    const source = parse(path, read(path))
    const bindings = scope(source)
    for (const stmt of source.program.body) {
      if (
        stmt.type !== 'ExportNamedDeclaration' ||
        stmt.declaration?.kind !== 'const'
      )
        continue
      for (const { id, init } of stmt.declaration.declarations) {
        if (
          id.name !== name ||
          init?.type !== 'CallExpression' ||
          bindings.imported(init.callee, helpers) !== 'cva'
        )
          continue
        visit(program, (n) => {
          if (n.type !== 'CallExpression') return
          const ref = binding(n.callee)
          if (ref?.from === from && ref.name === name)
            variants.set(
              declaration(n.callee),
              defineVariant(
                init,
                expand({
                  ...bindings,
                  layoutProps: new Set(),
                  variants: new Map(),
                  imported: (x) => bindings.imported(x, helpers),
                }),
              ),
            )
        })
      }
    }
  }
  const tokens = new Set()
  const layoutProps = new Set()
  const actions = new Set()
  let popup
  visit(program, (n, parent) => {
    if (
      file === 'packages/ui/src/picker-parts.tsx' &&
      n.type === 'FunctionDeclaration' &&
      parent.type === 'ExportNamedDeclaration' &&
      n.id?.name === 'PickerInput'
    )
      popup = propertyBinding(n.params[0], 'popup', false)
    if (
      file === 'packages/ui/src/layout.tsx' &&
      n.type === 'FunctionDeclaration' &&
      parent.type === 'ExportNamedDeclaration' &&
      layoutEntries.includes(n.id.name)
    ) {
      for (const prop of n.params[0]?.properties ?? [])
        if (prop.key?.name === 'className' && prop.value?.type === 'Identifier')
          layoutProps.add(prop.value.start)
    }
    if (n.type !== 'ImportDeclaration' || n.importKind === 'type') return
    for (const specifier of n.specifiers)
      if (actionName(specifier.imported?.name))
        actions.add(specifier.local.start)
    if (
      !internal &&
      ['class-variance-authority', 'clsx', 'tailwind-merge'].includes(
        n.source.value,
      )
    )
      report(n, 'UI-VARIANT', 'Use UI primitives')
  })
  const escaped = new Set()
  const constant = (n) => (escaped.has(declaration(n)) ? undefined : lookup(n))
  // A const declaration freezes the binding only. Admit aggregate values
  // exclusively when every use is a read in a checked context.
  visit(program, (n, parent) => {
    if (n.type !== 'Identifier') return
    const id = declaration(n)
    if (
      id === n.start ||
      !['ObjectExpression', 'ArrayExpression'].includes(lookup(n)?.type)
    )
      return
    if (parent.type === 'JSXSpreadAttribute') return
    if (parent.type === 'CallExpression' && imported(parent.callee) === 'cn')
      return
    if (parent.type === 'MemberExpression' && parent.object === n) {
      const consumer = parentOf(parent)
      if (
        consumer.type === 'JSXExpressionContainer' ||
        (consumer.type === 'CallExpression' &&
          imported(consumer.callee) === 'cn')
      )
        return
    }
    escaped.add(id)
  })
  const options = expand({
    declaration,
    layoutProps,
    constant,
    imported,
    variants,
  })
  function proposalMotion(node) {
    if (file !== 'packages/ui/src/timeline-bar.tsx') return false
    const attr =
      node.type === 'CallExpression' ? parentOf(parentOf(node)) : node
    if (attr?.type !== 'JSXAttribute' || attr.name.name !== 'className')
      return false
    const cell = parentOf(attr)
    const call = attr.value?.expression
    if (
      cell.name.name !== 'td' ||
      call?.type !== 'CallExpression' ||
      imported(call.callee) !== 'cn' ||
      call.arguments.length !== 2
    )
      return false
    const [base, motion] = call.arguments
    if (
      base.type !== 'CallExpression' ||
      !variants.has(declaration(base.callee)) ||
      motion.type !== 'LogicalExpression' ||
      motion.operator !== '&&' ||
      motion.right.value !==
        'motion-safe:transition-[translate,width] motion-safe:duration-base motion-safe:ease-enter'
    )
      return false
    let result = parentOf(parentOf(cell))
    while (result.type === 'ParenthesizedExpression') result = parentOf(result)
    if (result.type !== 'ReturnStatement') return false
    const owner = parentOf(parentOf(result))
    return (
      owner.type === 'FunctionDeclaration' &&
      owner.id?.name === 'TimelineBarPart' &&
      parentOf(owner).type === 'ExportNamedDeclaration'
    )
  }
  function forbiddenFade(attr) {
    const column = file === 'packages/ui/src/board-column.tsx'
    if (
      (!column && file !== 'packages/ui/src/board-lane.tsx') ||
      attr.type !== 'JSXAttribute'
    )
      return false
    const tag = parentOf(attr)
    if (!tag.attributes.some((a) => a.name?.name === 'data-forbidden'))
      return false
    if (tag.name.name !== 'div' && !basePart(tag.name, 'Button')) return false
    let owner = tag
    while (owner && owner.type !== 'FunctionDeclaration')
      owner = parentOf(owner)
    if (!owner || parentOf(owner).type !== 'ExportNamedDeclaration')
      return false
    if (column) return owner.id?.name === 'BoardColumnFrame'
    if (tag.name.name !== 'div') return false
    const marker =
      owner.id?.name === 'BoardLaneFrame'
        ? 'data-board-lane-actions'
        : owner.id?.name === 'BoardCell'
          ? 'data-board-cell'
          : undefined
    return (
      marker !== undefined &&
      tag.attributes.some((a) => a.name?.name === marker)
    )
  }
  function inspect(
    n,
    rows,
    implicit = [],
    action = false,
    tabsIndicator = false,
    sharedFocus = false,
  ) {
    const dataSurfaceBan =
      isDataSurfaceBanned(file, n, parentOf) && !proposalMotion(n)
    const tag = parentOf(n)?.name
    const minimum =
      (file === 'packages/ui/src/select.tsx' &&
        basePart(tag, 'Select', 'Positioner')) ||
      (file === 'packages/ui/src/search-select.tsx' &&
        basePart(tag, 'Combobox', 'Positioner'))
    const exact =
      file === 'packages/ui/src/space-switcher.tsx' &&
      basePart(tag, 'Menu', 'Positioner')
    const context = {
      file,
      dataSurfaceBan,
      tabsIndicator,
      sharedFocus,
      anchor: minimum ? 'min-w' : exact ? 'w' : undefined,
    }
    for (const row of rows) {
      const groups = new Map()
      const rounded = action && []
      const full = [...implicit, ...row]
      for (const token of full) {
        tokens.add(token)
        const id = utilityRule(
          token,
          rounded,
          token === 'motion-safe:transition-opacity' && forbiddenFade(n)
            ? { ...context, dataSurfaceBan: false }
            : context,
        )
        if (id) reject(id)
        if (!internal && !layout.has(token)) reject('UI-TOKEN')
        const group = token.match(
          /^(?:(?:inline-)?flex|grid|block|hidden|inline-block)$/,
        )
          ? 'display'
          : token.match(/^(gap(?:-[xy])?|items|justify|p[xy]?|m[xy]?)-/)?.[1]
        if (group) {
          if (groups.has(group) && groups.get(group) !== token)
            reject('UI-CONFLICT')
          groups.set(group, token)
        }
      }
      const rm = reducedMotionRule(full)
      if (rm) reject(rm)
      combinations.push({ node: n, row })
    }
  }
  function check(n, fn) {
    try {
      fn()
    } catch (e) {
      if (!e.message.startsWith('UI-')) throw e
      report(
        n,
        e.message,
        remedies[e.message] ??
          'Use static, non-conflicting classes on approved layout elements',
      )
    }
  }

  visit(program, (n, parent) => {
    if (n.type !== 'CallExpression' || imported(n.callee) !== 'cva') return
    check(n, () => {
      if (!internal || parent.type !== 'VariableDeclarator')
        reject('UI-VARIANT')
      const variant = defineVariant(n, options)
      variants.set(parent.id.start, variant)
      inspect(n, variant.rows, [], /button|link|anchor/i.test(parent.id.name))
    })
  })
  function basePart(node, name, part) {
    if (
      part &&
      (node?.type !== 'JSXMemberExpression' || node.property.name !== part)
    )
      return false
    const origin = binding(part ? node.object : node)
    return (
      origin?.from === '@base-ui/react/' + name.toLowerCase() &&
      origin.name === name
    )
  }
  function toolbarRender(receiver, value) {
    if (
      file === 'packages/ui/src/search-field.tsx' &&
      basePart(receiver, 'Toolbar', 'Input')
    ) {
      const input = constant(value)
      return basePart(input?.openingElement?.name, 'Input')
    }
    if (value?.type !== 'JSXElement') return false
    const part = value.openingElement.name
    if (file === 'packages/ui/src/agent-log.tsx')
      return (
        basePart(receiver, 'Collapsible', 'Panel') &&
        part.type === 'JSXIdentifier' &&
        part.name === 'section' &&
        value.openingElement.selfClosing &&
        value.openingElement.attributes.length === 0
      )
    if (file === 'packages/ui/src/node-flow-parts.tsx')
      return (
        basePart(receiver, 'Tooltip', 'Trigger') &&
        basePart(part, 'Tabs', 'Tab')
      )
    if (file === 'packages/ui/src/switch.tsx')
      return (
        basePart(receiver, 'Tooltip', 'Trigger') &&
        basePart(part, 'Switch', 'Root')
      )
    if (
      file === 'packages/ui/src/app-rail.tsx' ||
      file === 'packages/ui/src/sidebar.tsx'
    )
      return (
        basePart(receiver, 'Tooltip', 'Trigger') &&
        part.type === 'JSXIdentifier' &&
        part.name === 'a' &&
        !value.openingElement.selfClosing
      )
    if (file === 'packages/ui/src/search-dialog.tsx')
      return (
        basePart(receiver, 'Combobox', 'Item') &&
        part.type === 'JSXIdentifier' &&
        part.name === 'a' &&
        !value.openingElement.selfClosing
      )
    if (
      file === 'packages/ui/src/activity-feed.tsx' ||
      file === 'packages/ui/src/board-card.tsx' ||
      file === 'packages/ui/src/board-column.tsx' ||
      file === 'packages/ui/src/board-lane.tsx' ||
      file === 'packages/ui/src/breadcrumb.tsx' ||
      file === 'packages/ui/src/field.tsx' ||
      file === 'packages/ui/src/page-header.tsx' ||
      file === 'packages/ui/src/trend-chart.tsx'
    )
      return (
        basePart(receiver, 'Tooltip', 'Trigger') &&
        part.type === 'JSXIdentifier' &&
        part.name === 'span' &&
        value.openingElement.selfClosing &&
        value.openingElement.attributes.length === 0
      )
    if (
      file === 'packages/ui/src/filter-chip.tsx' ||
      file === 'packages/ui/src/filter-toolbar.tsx'
    )
      return (
        (basePart(receiver, 'Tooltip', 'Trigger') &&
          basePart(part, 'Popover', 'Trigger')) ||
        (basePart(receiver, 'Popover', 'Trigger') &&
          basePart(part, 'Toolbar', 'Button'))
      )
    if (file === 'packages/ui/src/menu.tsx')
      return (
        basePart(receiver, 'Tooltip', 'Trigger') &&
        basePart(part, 'Menu', 'Item')
      )
    const hint = basePart(receiver, 'Tooltip', 'Trigger')
    if (
      file === 'packages/ui/src/icon-button.tsx' &&
      hint &&
      basePart(part, 'Drawer', 'Close')
    )
      return (
        value.openingElement.selfClosing &&
        value.openingElement.attributes.length === 0
      )
    // This button can stay in place while it is disabled.
    if (
      file === 'packages/ui/src/icon-button.tsx' &&
      hint &&
      basePart(part, 'Button')
    )
      return true
    if (!basePart(part, 'Toolbar', 'Button')) return false
    if (
      file === 'packages/ui/src/controls.tsx' ||
      file === 'packages/ui/src/comment-thread.tsx'
    )
      return hint
    return (
      file === 'packages/ui/src/icon-button.tsx' &&
      (hint || basePart(receiver, 'Menu', 'Trigger'))
    )
  }
  function prop(n, name, value, receiver) {
    if (
      name === 'render' &&
      n.type === 'JSXAttribute' &&
      toolbarRender(receiver, value)
    )
      return
    if (
      [
        'style',
        'class',
        'classNames',
        'styles',
        'slotProps',
        'slotStyles',
        'dangerouslySetInnerHTML',
        'render',
        'css',
        'sx',
      ].includes(name)
    )
      reject('UI-STYLE')
    if (name !== 'className') return
    const primitive = imported(receiver)
    if (
      !internal &&
      !['div', 'main', 'section', 'nav', 'header', 'footer', 'aside'].includes(
        lookup(receiver)?.value ?? receiver.name,
      ) &&
      !layoutEntries.includes(primitive)
    )
      reject('UI-RECEIVER')
    const inspectBranch = (rows, sharedFocus) =>
      inspect(
        n,
        rows,
        {
          Stack: ['flex', 'flex-col'],
          Grid: ['grid'],
          Inline: ['flex', 'flex-wrap'],
        }[primitive],
        actions.has(declaration(receiver)) ||
          isAction(parentOf(n), lookup, spread),
        file === 'packages/ui/src/tabs.tsx' &&
          basePart(receiver, 'Tabs', 'Indicator'),
        sharedFocus,
      )
    if (
      value?.type === 'ConditionalExpression' &&
      direct(value.test, popup) &&
      basePart(receiver, 'Combobox', 'Input')
    ) {
      const [inside, standalone] = branches(value, (branch) =>
        options(branch, 1),
      )
      inspectBranch(inside, true)
      return inspectBranch(standalone, false)
    }
    inspectBranch(
      options(value),
      file === 'packages/ui/src/grid-editor.tsx' && basePart(receiver, 'Input'),
    )
  }
  visit(program, (n) => {
    if (n.type === 'JSXOpeningElement')
      for (const attr of n.attributes)
        check(attr, () => {
          if (attr.type === 'JSXSpreadAttribute') {
            const obj = spread(attr.argument)
            if (obj?.type !== 'ObjectExpression') reject('UI-SPREAD')
            for (const [name, value] of object(obj))
              prop(attr, name, value, n.name)
          } else
            prop(
              attr,
              attr.name.name,
              attr.value?.expression ?? attr.value,
              n.name,
            )
        })
    if (n.type === 'CallExpression' && imported(n.callee) === 'cn')
      check(n, () => inspect(n, options(n)))
  })
  return { tokens, combinations }
}

function branches(n, recurse) {
  const yes = recurse(n.consequent)
  const no = recurse(n.alternate)
  if (yes.length + no.length > 256) reject('UI-BUDGET')
  return [yes, no]
}
function expand({ declaration, layoutProps, constant, imported, variants }) {
  function options(node, depth = 0, stringOnly = false) {
    const n = unwrap(node)
    if (depth > 24) reject('UI-BUDGET')
    const recurse = (x) => options(x, depth + 1, stringOnly)
    if (
      stringOnly &&
      (['ArrayExpression', 'ObjectExpression', 'LogicalExpression'].includes(
        n?.type,
      ) ||
        (n?.type === 'Literal' && typeof n.value !== 'string'))
    )
      reject()
    if (n?.type === 'Literal') {
      if (typeof n.value === 'string')
        return [n.value.split(/\s+/).filter(Boolean)]
      if (n.value === null || typeof n.value === 'boolean') return [[]]
    }
    if (n?.type === 'Identifier') {
      if (!stringOnly && layoutProps.has(declaration(n))) return [[]]
      if (constant(n)) return recurse(constant(n))
    }
    if (n?.type === 'TemplateLiteral') {
      const parts = n.quasis.map((q) => q.value.cooked)
      n.expressions.forEach((x, i) => {
        if (
          (i > 0 && !parts[i]) ||
          (parts[i] && !/\s$/.test(parts[i])) ||
          (parts[i + 1] && !/^\s/.test(parts[i + 1]))
        )
          reject()
      })
      return combine(
        parts.flatMap((value, i) => {
          const part = recurse({ type: 'Literal', value })
          return i === n.expressions.length
            ? [part]
            : [part, options(n.expressions[i], depth + 1, true)]
        }),
      )
    }
    if (n?.type === 'ConditionalExpression') return branches(n, recurse).flat()
    if (n?.type === 'LogicalExpression')
      return [
        ...(n.operator === '&&' ? [[]] : recurse(n.left)),
        ...recurse(n.right),
      ]
    if (n?.type === 'ArrayExpression') return combine(n.elements.map(recurse))
    if (n?.type === 'ObjectExpression')
      return combine(
        [...object(n).keys()].map((value) => [
          [],
          ...recurse({ type: 'Literal', value }),
        ]),
      )
    if (
      n?.type === 'MemberExpression' &&
      n.object.type === 'Identifier' &&
      constant(n.object)
    ) {
      const table = object(constant(n.object))
      if (!table.size) reject()
      return [...table.values()].flatMap(recurse)
    }
    if (n?.type === 'CallExpression') {
      if (imported(n.callee) === 'cn')
        return combine(n.arguments.map((arg) => options(arg, depth + 1)))
      if (
        n.callee.type === 'Identifier' &&
        variants.has(declaration(n.callee))
      ) {
        const { params, rows } = variants.get(declaration(n.callee))
        if (n.arguments.length > 1) reject('UI-VARIANT')
        for (const [name, v] of object(
          n.arguments[0] ?? { type: 'ObjectExpression', properties: [] },
        )) {
          if (
            !params.has(name) ||
            !(
              (v.type === 'Identifier' && v.name === name) ||
              params.get(name).has(String(v.value))
            )
          )
            reject('UI-VARIANT')
        }
        return rows
      }
    }
    reject()
  }

  return options
}
function defineVariant(n, options) {
  const [base, config] = n.arguments
  const settings = config ? object(config) : new Map()
  const params = new Map()
  let variants = [{ condition: {}, classes: options(base) }]
  if (settings.has('variants')) {
    for (const [name, values] of object(settings.get('variants'))) {
      const choices = object(values)
      if (!choices.size || variants.length * choices.size > 256)
        reject('UI-BUDGET')
      params.set(name, choices)
      variants = variants.flatMap((v) =>
        [...choices].map(([value, classes]) => ({
          condition: { ...v.condition, [name]: value },
          classes: product(v.classes, options(classes)),
        })),
      )
    }
  }
  if (
    settings.has('compoundVariants') &&
    !settings.get('compoundVariants').elements
  )
    reject('UI-VARIANT')
  for (const compound of settings.get('compoundVariants')?.elements ?? []) {
    const data = object(compound)
    const matches = [...data].filter(
      ([k]) => !['class', 'className'].includes(k),
    )
    for (const [name, val] of matches) {
      if (
        !(val.elements ?? [val]).every((item) =>
          params.get(name)?.has(String(item.value)),
        )
      )
        reject('UI-VARIANT')
    }
    for (const v of variants) {
      if (
        matches.every(([name, val]) =>
          (val.elements ?? [val]).some(
            (item) => String(item.value) === v.condition[name],
          ),
        )
      )
        v.classes = product(
          v.classes,
          options(data.get('class') ?? data.get('className')),
        )
    }
  }
  const rows = variants.flatMap((v) => v.classes)
  if (!rows.length || rows.length > 256) reject('UI-BUDGET')
  return { rows, params }
}
