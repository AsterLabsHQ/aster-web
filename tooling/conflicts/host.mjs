import ts from 'typescript'
import { scan } from '../deps/policy.mjs'
import { json } from '../run.mjs'

const geometry = json('tooling/check-ui-policy/geometry.json')
if (
  !geometry.length ||
  geometry.some(
    (r) =>
      !r.file ||
      !/^--[\w-]+$/.test(r.variable) ||
      r.type !== 'number' ||
      r.unit !== 'px' ||
      !Number.isFinite(r.min) ||
      !Number.isFinite(r.max) ||
      r.min >= r.max,
  )
)
  throw Error('Invalid geometry registry')

// Match the local declaration, including both equivalent orders of the clamp.
function clamp(checker, id) {
  const fn = checker.getSymbolAtLocation(id)?.valueDeclaration
  if (
    !fn ||
    !ts.isFunctionDeclaration(fn) ||
    !fn.body ||
    fn.getSourceFile() !== id.getSourceFile() ||
    fn.body.statements.length !== 2
  )
    return false
  const [init, result] = fn.body.statements
  if (
    !ts.isVariableStatement(init) ||
    !ts.isReturnStatement(result) ||
    !result.expression ||
    !ts.isTemplateExpression(result.expression)
  )
    return false
  const { declarations } = init.declarationList
  const [binding] = declarations
  if (declarations.length !== 1 || !ts.isIdentifier(binding.name)) return false
  const { head, templateSpans } = result.expression
  const call = templateSpans[0].expression
  const compact = (node) => node.getText().replace(/\s+/g, '')
  return (
    fn.parameters.map(compact).join(',') ===
      'value:number,min:number,max:number' &&
    fn.type?.kind === ts.SyntaxKind.StringKeyword &&
    [
      'Math.max(min,Math.min(max,value))',
      'Math.min(max,Math.max(min,value))',
    ].some(
      (expr) =>
        compact(init.declarationList) ===
        'const' + binding.name.getText() + '=' + expr,
    ) &&
    !head.text &&
    templateSpans.length === 1 &&
    templateSpans[0].literal.text === 'px' &&
    ts.isCallExpression(call) &&
    !ts.isOptionalChain(call) &&
    !call.typeArguments &&
    ts.isIdentifier(call.expression) &&
    call.expression.text === 'String' &&
    call.arguments.length === 1 &&
    ts.isIdentifier(call.arguments[0]) &&
    checker.getSymbolAtLocation(call.arguments[0])?.valueDeclaration ===
      binding &&
    ['Math', 'String'].every((key) =>
      checker
        .resolveName(key, fn.body, ts.SymbolFlags.Value, false)
        ?.valueDeclaration?.getSourceFile()
        .fileName.endsWith('/lib.es5.d.ts'),
    )
  )
}

function bound(node, expected) {
  if (
    ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.MinusToken
  )
    return (
      ts.isNumericLiteral(node.operand) &&
      -Number(node.operand.text) === expected
    )
  return ts.isNumericLiteral(node) && Number(node.text) === expected
}
function registered(file, setter, checker) {
  const call = setter.parent
  if (
    !ts.isCallExpression(call) ||
    ts.isOptionalChain(call) ||
    !ts.isIdentifier(setter.expression.expression) ||
    call.expression !== setter ||
    call.arguments.length !== 2
  )
    return false
  const [variable, px] = call.arguments
  if (
    !ts.isStringLiteral(variable) ||
    !ts.isCallExpression(px) ||
    ts.isOptionalChain(px) ||
    !ts.isIdentifier(px.expression) ||
    px.expression.text !== 'px' ||
    px.arguments.length !== 3 ||
    ts.isSpreadElement(px.arguments[0])
  )
    return false
  const rule = geometry.find(
    (r) => r.file === file && r.variable === variable.text,
  )
  return (
    rule &&
    bound(px.arguments[1], rule.min) &&
    bound(px.arguments[2], rule.max) &&
    clamp(checker, px.expression)
  )
}

const grants = {
  __proto__: null,
  'packages/platform/src/browser.ts':
    'Document.getElementById HTMLElement.lang Document.documentElement Document.title Location.pathname Location.search Location.hash URLSearchParams.size History.replaceState Location.origin Location.reload Window.addEventListener Console.error',
  'packages/platform/src/index.ts':
    'AbortController.signal AbortController.abort',
  'packages/transport/src/index.ts':
    'Headers.get Response.headers Body.arrayBuffer TextDecoder.decode AbortSignal.timeout Response.status Headers.set AbortSignal.any AbortSignal.throwIfAborted Response.ok Headers.has',
  'apps/storybook/src/foundation.stories.tsx':
    'Element.closest CSSStyleDeclarationBase.getPropertyValue',
}
const dom = (d) =>
  /\/lib\.dom(?:\.[^/]+)?\.d\.ts$/.test(d.getSourceFile().fileName)
const branches = (type) => (type.isUnion() ? type.types : [type])

export function checkHost(files, overrides = new Map(), architecture = true) {
  const options = {
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    types: [],
    allowJs: true,
    resolveJsonModule: true,
  }
  const host = ts.createCompilerHost(options)
  const load = host.readFile.bind(host)
  host.readFile = (file) => overrides.get(file) ?? load(file)
  const program = ts.createProgram(files, options, host)
  const checker = program.getTypeChecker()
  const at = (node) => checker.getTypeAtLocation(node)
  function field(type, name) {
    const symbol = type.getProperty(name)
    return symbol && checker.getTypeOfSymbol(symbol)
  }
  return files.flatMap((file) => {
    const source = program.getSourceFile(file)
    if (!source) throw Error('ARCH-COVERAGE ' + file)
    const ui = file.startsWith('packages/ui/src/')
    const render =
      /^packages\/(grid|timeline)\/src\//.test(file) &&
      !/\.worker\.|\/workers?\//.test(file)
    const restricted = !ui && !grants[file]
    const allowed =
      grants[file]?.split(' ') ??
      (ui
        ? [
            'HTMLOrSVGElement.focus',
            'Element.setPointerCapture',
            'Element.releasePointerCapture',
            'Element.hasPointerCapture',
          ]
        : [])
    const receivers = new Map(),
      issues = new Map(),
      styles = new Set()
    function deny(n, detail, id = 'ARCH-DOM') {
      const start = n.getStart()
      const { line, character } = source.getLineAndCharacterOfPosition(start)
      issues.set(start, {
        id,
        file,
        line: line + 1,
        column: character + 1,
        detail: 'Use a registered adapter for ' + detail,
      })
    }
    function member(n, declarations) {
      for (const d of declarations ?? []) {
        if (!dom(d) || ts.isFunctionDeclaration(d)) continue
        const key =
          (d.parent.name ?? d.parent.parent?.name)?.getText() +
          '.' +
          d.name?.getText()
        if (allowed.includes(key)) continue
        if (
          key === 'CSSStyleDeclarationBase.setProperty' &&
          ts.isPropertyAccessExpression(n) &&
          ts.isPropertyAccessExpression(n.expression) &&
          n.expression.name.text === 'style'
        ) {
          styles.add(n.expression)
          if (!registered(file, n, checker))
            deny(n, 'bounded px(value, min, max) geometry', 'UI-GEOMETRY')
        } else if (!styles.has(n)) deny(n, key)
      }
    }
    function inspect(n) {
      if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
        const type = at(n.tagName)
        const target = checker.getBaseConstraintOfType(type) ?? type
        if (
          !(ts.isIdentifier(n.tagName) && /^[a-z]/.test(n.tagName.text)) &&
          branches(target).some((t) => t.flags & ts.TypeFlags.StringLike)
        )
          receivers.set(
            n.getStart(),
            target.isStringLiteral() ? target.value : '',
          )
      }
      if (ts.isPropertyAccessExpression(n))
        member(n, checker.getSymbolAtLocation(n.name)?.declarations)
      if (ts.isElementAccessExpression(n)) {
        const target = checker.getNonNullableType(at(n.expression))
        for (const k of branches(at(n.argumentExpression)))
          if (k.isStringLiteral())
            member(n, target.getProperty(k.value)?.declarations)
      }
      if (ts.isCallExpression(n)) {
        const d = checker.getResolvedSignature(n)?.declaration
        if (d) member(n.expression, [d])
      }
      if (ts.isBindingElement(n) && ts.isObjectBindingPattern(n.parent)) {
        const key = (n.propertyName?.expression ?? n.propertyName ?? n.name)
          .text
        if (key) member(n, at(n.parent).getProperty(key)?.declarations)
      }
      if (ts.isJsxAttributes(n)) {
        const props = checker.getContextualType(n)
        const attrs = new Map()
        for (const attr of n.properties) {
          if (ts.isJsxAttribute(attr))
            attrs.set(attr.name.getText(), [attr, at(attr)])
          else {
            const spread = at(attr.expression)
            for (const part of branches(spread))
              for (const { name } of part.getProperties())
                attrs.set(name, [attr, field(spread, name)])
          }
        }
        candidates: for (const type of props ? branches(props) : []) {
          for (const [name, [, value]] of attrs) {
            const expected = props.isUnion() && field(type, name)
            if (
              expected &&
              value &&
              (value.isLiteral() ||
                value.flags & ts.TypeFlags.BooleanLiteral) &&
              !checker.isTypeAssignableTo(value, expected)
            )
              continue candidates
          }
          for (const [name, [attr]] of attrs)
            member(attr, type.getProperty(name)?.declarations)
        }
      }
      if (
        ts.isTypeReferenceNode(n) &&
        restricted &&
        !(
          render &&
          ['HTMLElement', 'HTMLDivElement'].includes(n.typeName.getText())
        ) &&
        checker.getSymbolAtLocation(n.typeName)?.declarations?.some(dom)
      )
        deny(n, n.typeName.getText())
      ts.forEachChild(n, inspect)
    }
    inspect(source)
    return [
      ...issues.values(),
      ...(architecture ? scan(file, source.text, receivers) : []),
    ]
  })
}
