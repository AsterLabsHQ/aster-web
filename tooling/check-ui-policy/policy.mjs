import { isDependencyPath, writes } from '../deps/capabilities.mjs'
import { fields, key, scope, unwrap } from '../conflicts/scope.mjs'
import { parse, read, visit } from '../deps/source.mjs'
import { edge } from '../deps/policy.mjs'
import { parsers as postcss } from 'prettier/plugins/postcss'
import { classes, isDataSurfaceBanned } from './classes.mjs'
import {
  actionAttribute,
  declarationRule,
  rawColor,
  reducedMotionRule,
  remedies,
  utilityRule,
} from './values.mjs'

function actionSubject({ nodes }) {
  const subject = nodes.slice(
    nodes.findLastIndex((n) => n.type === 'selector-combinator') + 1,
  )
  const tag = subject
    .find((n) => n.type === 'selector-tag')
    ?.value.toLowerCase()
  return (
    /^(button|a|link)$/.test(tag) ||
    subject.some(
      (n) =>
        n.operator === '=' &&
        actionAttribute(tag, n.attribute, n.raws.unquoted),
    )
  )
}

export function scanCss(file, text = read(file)) {
  const diagnostics = []
  const root = postcss.css.parse(text, { parser: 'css' })
  function inspect(node, rounded) {
    function report(id, detail = remedies[id]) {
      const { line, column } = node.source.start
      diagnostics.push({ file, line, column, id, detail })
    }
    if (node.type === 'css-rule')
      rounded = node.selector.nodes.some(actionSubject) && []
    if (node.type === 'css-decl') {
      const value = node.raws.value.replace(/\/\*[\s\S]*?\*\//g, '')
      if (file !== 'packages/tokens/src/theme.css') {
        if (rawColor(value)) report('UI-COLOR')
        const id = declarationRule(node.prop, value)
        if (id) report(id)
      }
      for (const [, spec] of value.matchAll(
        /url\(\s*['"]?(@fontsource-variable\/inter[^'")\s]*)/g,
      ))
        if (edge(file, spec))
          report(
            'ARCH-EDGE',
            'Use only the Inter Latin WOFF2 in the UI stylesheet',
          )
    }
    if (node.type === 'css-atrule') {
      const params = node.raws.params
      if (node.name === 'apply') {
        const applied = params.trim().split(/\s+/).filter(Boolean)
        let reported = false
        for (const token of applied) {
          const id = utilityRule(token, rounded, { file })
          if (id) {
            report(id)
            reported = true
          }
        }
        if (!reported) {
          const rm = reducedMotionRule(applied)
          if (rm) report(rm)
        }
      }
      if (node.name === 'import') {
        const spec = /["'](@fontsource-variable\/inter(?:\/[^"']*)?)["']/.exec(
          params,
        )?.[1]
        if (spec && edge(file, spec))
          report(
            'ARCH-EDGE',
            'Import the Inter Latin subset only in the UI stylesheet',
          )
      }
    }
    node.nodes?.forEach((child) => inspect(child, rounded))
  }
  inspect(root)
  return diagnostics
}

const paintProp =
  /^(?:fill|stroke|background|border|outline|style[s]?|css|sx|(?:box|text)Shadow)$|color$/i
function resolveAlias(node, constant) {
  let ref = unwrap(node)
  const seen = new Set()
  while (ref?.type === 'Identifier' && constant(ref) && !seen.has(ref)) {
    seen.add(ref)
    ref = constant(ref)
  }
  return ref
}
function paintValues(program, { constant, local, parent }) {
  const values = new Set()
  function mark(node) {
    const n = unwrap(node)
    if (!n || values.has(n)) return
    values.add(n)
    if (n.type === 'Identifier') mark(constant(n))
    if (n.type === 'MemberExpression')
      mark(fields(local(n.object))?.get(key(n)))
    if (n.type === 'TemplateLiteral')
      [...n.quasis, ...n.expressions].forEach(mark)
    if (n.type === 'ConditionalExpression')
      [n.consequent, n.alternate].forEach(mark)
    if (n.type === 'LogicalExpression' || n.type === 'BinaryExpression')
      [n.left, n.right].forEach(mark)
  }
  const hues = new Set()
  visit(program, (n) => {
    if (n.type !== 'JSXAttribute' || n.name.name !== 'hue') return
    const member = resolveAlias(n.value?.expression, constant)
    if (member?.type === 'MemberExpression' && key(member) === 'color')
      hues.add(local(member.object))
  })
  visit(program, (n) => {
    if (n.type === 'JSXSpreadAttribute')
      mark(fields(local(n.argument))?.get('color'))
    if (n.type === 'JSXAttribute' && paintProp.test(n.name.name))
      mark(n.value?.expression ?? n.value)
    if (
      n.type === 'Property' &&
      paintProp.test(key(n)) &&
      !(key(n) === 'color' && hues.has(parent(n)))
    )
      mark(n.value)
    if (n.type === 'AssignmentExpression' && paintProp.test(key(n.left)))
      mark(n.right)
  })
  return values
}

const factories = new Set(['createElement', 'cloneElement'])
function factory(n, { binding, constant, parent }, file) {
  const member = n.type === 'MemberExpression'
  const pattern =
    n.type === 'VariableDeclarator' && n.id.type === 'ObjectPattern'
  if (!member && !pattern && n.type !== 'Identifier') return false
  const ref =
    member || pattern ? resolveAlias(member ? n.object : n.init, constant) : n
  const origin = binding(ref)
  if (origin?.from !== 'react') return false
  if (member || pattern) {
    if (!['*', 'default'].includes(origin.name)) return false
    return (pattern ? n.id.properties : [n]).some((p) => factories.has(key(p)))
  }
  if (!factories.has(origin.name)) return false
  const call = parent(n)
  return !(
    file === 'packages/i18n/src/catalog.ts' &&
    origin.name === 'createElement' &&
    call.type === 'CallExpression' &&
    call.callee === n &&
    call.arguments.length === 3 &&
    binding(call.arguments[0])?.from === 'react-i18next' &&
    binding(call.arguments[0]).name === 'I18nextProvider' &&
    parent(call).type === 'ReturnStatement' &&
    parent(parent(parent(call))).id?.name === 'LocaleProvider'
  )
}

export function scan(file, text) {
  const source = parse(file, text)
  const { program, report } = source
  const bindings = scope(source)
  const { global } = bindings
  const { allowedObject, dynamic } = writes(file, bindings)
  const utilities = []
  const paint = paintValues(program, bindings)
  visit(program, (n) => {
    const value =
      n.type === 'Literal'
        ? n.value
        : n.type === 'TemplateElement'
          ? n.value.cooked
          : undefined
    if (typeof value === 'string') {
      if (!file.startsWith('packages/tokens/') && rawColor(value, paint.has(n)))
        report(n, 'UI-COLOR', remedies['UI-COLOR'])
      // Class tables may be exported without an in-file className consumer.
      const context = {
        file,
        dataSurfaceBan: isDataSurfaceBanned(file, n, bindings.parent),
      }
      const parent = bindings.parent(n)
      if (
        file === 'packages/ui/src/field.tsx' &&
        value ===
          'input:not([type="hidden"]):enabled, textarea:enabled, button:enabled' &&
        parent?.type === 'CallExpression' &&
        parent.callee.property?.name === 'querySelector'
      )
        return
      // The value of a type is never a class.
      if (parent?.type === 'TSLiteralType') return
      for (const token of value.split(/\s+/)) {
        if (/^\[[^\]:]+\]$/.test(token)) continue
        const id = utilityRule(token, undefined, context)
        if (id) utilities.push({ token, id, n })
      }
    }
    if (n.type === 'Identifier') {
      const name = global(n)
      if (
        (name === 'Object' && !allowedObject(n)) ||
        name === 'Reflect' ||
        name === 'Proxy'
      )
        report(n, 'UI-STYLE', 'Restrict bulk writes to local literals')
    }
    if (
      n.type === 'JSXOpeningElement' &&
      ['style', 'link'].includes(
        bindings.constant(n.name)?.value ?? n.name.name,
      )
    )
      report(n, 'UI-STYLE', 'Load styles only through the shared CSS entry')
    if (
      (n.type === 'MemberExpression' && dynamic(n)) ||
      (n.type === 'Property' &&
        n.computed &&
        n.key.type !== 'Literal' &&
        bindings.parent(n).type === 'ObjectPattern')
    )
      report(n, 'UI-STYLE', 'Use static keys')
    if (
      n.type === 'JSXAttribute' &&
      n.name.name === 'd' &&
      bindings.parent(n).name.name === 'path' &&
      n.value?.type !== 'Literal' &&
      ((file !== 'packages/ui/src/timeline-links.tsx' &&
        file !== 'packages/ui/src/node-flow-parts.tsx') ||
        !isDependencyPath(n.value?.expression, bindings))
    )
      report(
        n,
        'UI-GEOMETRY',
        'Supply a routed dependency path through DependencyPath',
      )
    if (factory(n, bindings, file))
      report(n, 'UI-STYLE', 'Use checked JSX props')
    if (
      n.type === 'ImportDeclaration' &&
      /\.css$/.test(n.source.value) &&
      !(n.source.value === '@aster/ui/styles.css' && file.startsWith('apps/'))
    )
      report(n, 'UI-STYLE', 'Use the shared stylesheet')
  })
  const checked = classes(source, bindings)
  for (const { token, id, n } of utilities)
    if (!checked.tokens.has(token)) report(n, id, remedies[id])
  return { ...source, ...checked }
}
