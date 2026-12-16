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
      !(r.min < r.max),
  )
)
  throw Error('Invalid geometry registry')

function registered(file, setter) {
  const call = setter.parent
  if (
    !ts.isCallExpression(call) ||
    call.expression !== setter ||
    call.arguments.length !== 2
  )
    return false
  const [variable, template] = call.arguments
  if (
    !ts.isStringLiteral(variable) ||
    !ts.isTemplateExpression(template) ||
    template.head.text ||
    template.templateSpans.length !== 1
  )
    return false
  const { expression, literal } = template.templateSpans[0]
  const amount = Number(expression.getText())
  return geometry.some(
    (r) =>
      r.file === file &&
      r.variable === variable.text &&
      r.unit === literal.text &&
      amount >= r.min &&
      amount <= r.max,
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
    const ui = file.startsWith('packages/ui/')
    const restricted =
      !ui && !grants[file] && !geometry.some((r) => r.file === file)
    const allowed =
      grants[file]?.split(' ') ?? (ui ? ['HTMLOrSVGElement.focus'] : [])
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
          if (!registered(file, n)) deny(n, 'numeric geometry', 'UI-GEOMETRY')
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
