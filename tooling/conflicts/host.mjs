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

const PAN_BRIDGE = 'packages/ui/src/pan-bridge.ts'
const PAN_MEMBERS = new Set([
  'addEventListener',
  'removeEventListener',
  'scrollLeft',
])
const MOTION_FILE = 'packages/ui/src/motion.ts'
const INPUT_FOCUS = 'packages/ui/src/input-focus.ts'
const BOARD_DRAG = 'packages/ui/src/board-drag.ts'
const GRID_CLIPBOARD = 'packages/ui/src/grid-clipboard.ts'
const BULK_WIDTH = 'packages/ui/src/bulk-width.ts'
const EDGE_SCROLL = 'packages/ui/src/edge-scroll.ts'
const REORDER_GEOMETRY = 'packages/ui/src/reorder-list/geometry.ts'
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const MOTION_MEMBERS = new Set([
  'matchMedia',
  'matches',
  'addEventListener',
  'removeEventListener',
  'addListener',
  'removeListener',
  'onchange',
])

const grants = {
  __proto__: null,
  'packages/platform/src/browser.ts':
    'Document.getElementById HTMLElement.lang Document.documentElement Document.title NavigatorLocks.locks Location.pathname Location.search Location.hash URLSearchParams.size History.replaceState Location.origin Location.assign Location.reload Window.addEventListener Window.removeEventListener KeyboardEvent.key KeyboardEvent.ctrlKey KeyboardEvent.metaKey KeyboardEvent.altKey KeyboardEvent.shiftKey KeyboardEvent.repeat KeyboardEvent.code KeyboardEvent.isComposing Event.defaultPrevented Event.preventDefault ParentNode.querySelector Element.closest PageTransitionEvent.persisted Console.error Crypto.randomUUID Navigator.clipboard Clipboard.writeText Navigator.locks LockManager.request',
  'packages/platform/src/kept.ts': 'Storage.getItem Storage.setItem',
  'packages/platform/src/save-file.ts':
    'Document.createElement URL.createObjectURL URL.revokeObjectURL HTMLHyperlinkElementUtils.href HTMLAnchorElement.download HTMLElement.click',
  'packages/grid/src/paste-job.ts':
    'ImportMeta.url Worker.addEventListener Worker.terminate Worker.postMessage MessageEvent.data',
  'packages/grid/src/window.ts': 'HTMLElement.offsetHeight',
  'packages/grid/src/worker/entry.ts': 'MessageEvent.data',
  'packages/ui/src/choice-search.ts':
    'AbortController.signal AbortController.abort',
  'packages/platform/src/resource-owner.ts':
    'AbortController.signal AbortController.abort',
  'packages/transport/src/index.ts':
    'Headers.get Response.headers Body.arrayBuffer TextDecoder.decode AbortSignal.timeout Response.status Headers.set AbortSignal.any AbortSignal.throwIfAborted Response.ok Headers.has URLSearchParams.toString Body.blob',
  'packages/transport/src/form.ts': 'FormData.append',
  'packages/transport/src/session.ts': 'AbortSignal.aborted',
  'packages/transport/src/send-file.ts': 'AbortSignal.aborted',
  'packages/transport/src/bytes.ts':
    'Blob Blob.arrayBuffer Blob.slice Blob.size Crypto.subtle SubtleCrypto.digest AbortSignal.any AbortSignal.timeout AbortSignal.throwIfAborted AbortSignal.addEventListener AbortSignal.removeEventListener XMLHttpRequest.abort XMLHttpRequest.open XMLHttpRequest.setRequestHeader XMLHttpRequest.upload XMLHttpRequestUpload.addEventListener XMLHttpRequest.addEventListener XMLHttpRequest.status XMLHttpRequest.send ProgressEvent.loaded',
  'packages/ui/src/file-input.tsx': 'HTMLElement.click',
  'packages/ui/src/file-transfer.ts':
    'Blob.size HTMLInputElement.files DataTransfer.types DataTransfer.files',
  'packages/editor/src/dom.ts':
    'Element.closest Element.getBoundingClientRect DOMRectReadOnly.top DOMRectReadOnly.bottom DOMRectReadOnly.left DOMRect.width Element.ownerDocument Document.addEventListener Document.removeEventListener MouseEvent.button KeyboardEvent KeyboardEvent.key KeyboardEvent.code KeyboardEvent.ctrlKey KeyboardEvent.metaKey KeyboardEvent.altKey KeyboardEvent.shiftKey KeyboardEvent.isComposing Event.stopPropagation Event.preventDefault Element.textContent Element.getAttribute ParentNode.querySelector ParentNode.querySelectorAll DragEvent.dataTransfer DataTransfer.types DataTransfer.files ClipboardEvent.clipboardData',
  'packages/ui/src/composer-parts.tsx':
    'Element.ownerDocument DocumentOrShadowRoot.activeElement Element.scrollIntoView Node.contains HTMLInputElement.value',
  'packages/ui/src/field.tsx': 'HTMLOrSVGElement.focus Element.matches',
  'packages/ui/src/date-range-days.tsx': 'HTMLOrSVGElement.focus',
  'packages/ui/src/date-range-field.tsx': 'HTMLOrSVGElement.focus',
  'packages/ui/src/date-range-picker.tsx':
    'Node.contains HTMLOrSVGElement.focus',
  'packages/ui/src/date-range-presets.tsx': 'HTMLOrSVGElement.focus',
  'packages/ui/src/grid-editor.tsx':
    'HTMLOrSVGElement.focus HTMLInputElement.value',
  [INPUT_FOCUS]:
    'HTMLInputElement.select KeyboardEvent.isComposing Element.ownerDocument Document.body Node.contains',
  'apps/storybook/src/foundation.stories.tsx':
    'Element.closest CSSStyleDeclarationBase.getPropertyValue',
}

function textareaChange(node, checker) {
  const fn = enclosingFn(node)
  if (!fn || !ts.isArrowFunction(fn) || !ts.isJsxExpression(fn.parent))
    return false
  const attr = fn.parent.parent
  return (
    ts.isJsxAttribute(attr) &&
    attr.name.getText() === 'onChange' &&
    attr.parent.parent.tagName.getText() === 'textarea' &&
    ts.isCallExpression(node.parent) &&
    node.parent.arguments[0] === node &&
    directParam(node.expression.expression, fn, checker)
  )
}

function editorRef(node, checker) {
  if (
    !ts.isPropertyAccessExpression(node) ||
    node.name.text !== 'current' ||
    !ts.isIdentifier(node.expression)
  )
    return false
  const sym = checker.getSymbolAtLocation(node.expression)
  const decl = sym?.valueDeclaration
  if (!decl || !ts.isVariableDeclaration(decl)) return false
  const fn = enclosingFn(decl)
  if (!fn || !ts.isFunctionDeclaration(fn) || fn.name?.text !== 'Field')
    return false
  let attached = false
  function find(part) {
    if (
      ts.isJsxAttribute(part) &&
      part.name.getText() === 'ref' &&
      part.parent.parent.tagName.getText() === 'div' &&
      part.initializer &&
      ts.isJsxExpression(part.initializer) &&
      part.initializer.expression &&
      checker.getSymbolAtLocation(part.initializer.expression) === sym
    )
      attached = true
    ts.forEachChild(part, find)
  }
  find(fn)
  return attached
}

function namedImport(id, checker, from, name) {
  if (!ts.isIdentifier(id)) return false
  const spec = checker.getSymbolAtLocation(id)?.declarations?.[0]
  return (
    spec &&
    ts.isImportSpecifier(spec) &&
    (spec.propertyName ?? spec.name).text === name &&
    spec.parent.parent.parent.moduleSpecifier.text === from
  )
}

function paneFocusMark(node, checker) {
  const call = node.parent
  if (
    !ts.isPropertyAccessExpression(node) ||
    !node.questionDotToken ||
    !ts.isCallExpression(call) ||
    call.expression !== node ||
    call.questionDotToken ||
    call.typeArguments ||
    call.arguments.length !== 2 ||
    !ts.isExpressionStatement(call.parent)
  )
    return false
  const owner = enclosingFn(call)
  const [attribute, focused] = call.arguments
  return (
    owner &&
    ts.isFunctionDeclaration(owner) &&
    ts.isSourceFile(owner.parent) &&
    owner.name?.text === 'markPaneFocus' &&
    owner.body?.statements.length === 1 &&
    owner.body.statements[0] === call.parent &&
    owner.parameters.length === 2 &&
    owner.parameters[0].type?.getText().replace(/\s/g, '') ===
      'HTMLElement|null' &&
    owner.parameters[1].type?.kind === ts.SyntaxKind.BooleanKeyword &&
    directParam(node.expression, owner, checker)?.valueDeclaration ===
      owner.parameters[0] &&
    ts.isStringLiteral(attribute) &&
    attribute.text === 'data-pane-focused' &&
    directParam(focused, owner, checker)?.valueDeclaration ===
      owner.parameters[1]
  )
}

function flowViewport(node, owner, checker) {
  if (
    !node ||
    !ts.isPropertyAccessExpression(node) ||
    node.name.text !== 'current' ||
    !ts.isIdentifier(node.expression)
  )
    return false
  const ref = checker.getSymbolAtLocation(node.expression)
  const decl = ref?.valueDeclaration
  if (
    !decl ||
    !ts.isVariableDeclaration(decl) ||
    enclosingFn(decl) !== owner ||
    !(decl.parent.flags & ts.NodeFlags.Const) ||
    !decl.initializer ||
    !ts.isCallExpression(decl.initializer) ||
    decl.initializer.arguments.length !== 1 ||
    decl.initializer.arguments[0].kind !== ts.SyntaxKind.NullKeyword ||
    !namedImport(decl.initializer.expression, checker, 'react', 'useRef')
  )
    return false
  const targets = []
  function find(part) {
    if (
      ts.isJsxAttribute(part) &&
      part.name.getText() === 'ref' &&
      part.initializer &&
      ts.isJsxExpression(part.initializer) &&
      part.initializer.expression &&
      checker.getSymbolAtLocation(part.initializer.expression) === ref
    )
      targets.push(part.parent.parent.tagName)
    ts.forEachChild(part, find)
  }
  find(owner)
  const [target] = targets
  return (
    targets.length === 1 &&
    ts.isPropertyAccessExpression(target) &&
    target.name.text === 'Viewport' &&
    namedImport(
      target.expression,
      checker,
      '@base-ui/react/scroll-area',
      'ScrollArea',
    )
  )
}

function enclosingFn(node) {
  for (let cur = node.parent; cur; cur = cur.parent)
    if (ts.isFunctionLike(cur)) return cur
}

function isWithin(node, ancestor) {
  for (let cur = node; cur; cur = cur.parent) if (cur === ancestor) return true
  return false
}

function directParam(id, ownerFn, checker) {
  if (!ts.isIdentifier(id)) return
  const sym = checker.getSymbolAtLocation(id)
  if (!sym || sym.declarations?.length !== 1) return
  const [decl] = sym.declarations
  if (
    !ts.isParameter(decl) ||
    decl.parent !== ownerFn ||
    decl.dotDotDotToken ||
    !ts.isIdentifier(decl.name)
  )
    return
  return sym
}

function isPassiveOnly(node) {
  if (!ts.isObjectLiteralExpression(node) || node.properties.length !== 1)
    return false
  const [prop] = node.properties
  return (
    ts.isPropertyAssignment(prop) &&
    ((ts.isIdentifier(prop.name) && prop.name.text === 'passive') ||
      (ts.isStringLiteral(prop.name) && prop.name.text === 'passive')) &&
    prop.initializer.kind === ts.SyntaxKind.TrueKeyword
  )
}

function isWriteTarget(node) {
  let cur = node
  while (cur.parent) {
    const p = cur.parent
    if (
      ts.isParenthesizedExpression(p) ||
      ts.isArrayLiteralExpression(p) ||
      ts.isObjectLiteralExpression(p) ||
      ts.isSpreadElement(p) ||
      ts.isShorthandPropertyAssignment(p) ||
      (ts.isPropertyAssignment(p) && p.initializer === cur)
    ) {
      cur = p
      continue
    }
    if (
      ts.isBinaryExpression(p) &&
      p.left === cur &&
      p.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      p.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    )
      return true
    if (
      (ts.isPrefixUnaryExpression(p) &&
        (p.operator === ts.SyntaxKind.PlusPlusToken ||
          p.operator === ts.SyntaxKind.MinusMinusToken)) ||
      ts.isPostfixUnaryExpression(p)
    )
      return true
    if (
      (ts.isForInStatement(p) || ts.isForOfStatement(p)) &&
      p.initializer === cur
    )
      return true
    return false
  }
  return false
}

function isReassigned(sym, ownerFn, checker) {
  let mutated = false
  function walk(node) {
    if (mutated) return
    if (
      ts.isIdentifier(node) &&
      checker.getSymbolAtLocation(node) === sym &&
      isWriteTarget(node)
    ) {
      mutated = true
      return
    }
    ts.forEachChild(node, walk)
  }
  if (ownerFn.body) walk(ownerFn.body)
  return mutated
}

function cleanupStatements(statement) {
  const fn =
    statement && ts.isReturnStatement(statement) && statement.expression
  if (
    fn &&
    ts.isArrowFunction(fn) &&
    !fn.parameters.length &&
    ts.isBlock(fn.body)
  )
    return fn.body.statements
}

// Links that come into view when they lead to the current place.
const currentLinks = new Map([
  ['packages/ui/src/sidebar.tsx', 'SidebarItem'],
  ['packages/ui/src/page-sections.tsx', 'SectionLink'],
])

function gridMembers(file, source, checker) {
  const approved = new Map()
  const matches = (node, id) =>
    ts.isIdentifier(node) &&
    ts.isIdentifier(id) &&
    checker.getSymbolAtLocation(node)?.valueDeclaration === id.parent
  const header = file === 'packages/ui/src/page-header.tsx'
  const link = currentLinks.get(file)
  if (header || link !== undefined) {
    function visitShell(attr) {
      ts.forEachChild(attr, visitShell)
      if (
        !ts.isJsxAttribute(attr) ||
        !attr.initializer ||
        !ts.isJsxExpression(attr.initializer)
      )
        return
      const value = attr.initializer.expression
      if (!value) return
      const tag = attr.parent.parent.tagName.getText()
      const owner = enclosingFn(attr)
      if (!owner || !ts.isFunctionDeclaration(owner)) return
      const reveal =
        !header &&
        tag === 'a' &&
        owner.name?.text === link &&
        attr.name.getText() === 'ref' &&
        ts.isConditionalExpression(value)
      const tabs =
        header &&
        tag === 'div' &&
        owner.name?.text === 'PageHeader' &&
        attr.name.getText() === 'onFocus' &&
        attr.parent.properties.some(
          (p) =>
            ts.isJsxAttribute(p) && p.name.getText() === 'data-header-tabs',
        )
      if (!reveal && !tabs) return
      const handler = reveal ? value.whenTrue : value
      if (!ts.isIdentifier(handler)) return
      const fn = checker.getSymbolAtLocation(handler)?.valueDeclaration
      if (!fn || !ts.isFunctionDeclaration(fn) || fn.parameters.length !== 1)
        return
      const param = fn.parameters[0].name
      const receiver = directParam(param, fn, checker)
      const first = fn.body?.statements[0]
      if (
        !receiver ||
        isReassigned(receiver, fn, checker) ||
        !first ||
        !ts.isExpressionStatement(first)
      )
        return
      const expr = first.expression
      if (!ts.isCallExpression(expr) || expr.arguments.length !== 1) return
      const arg = expr.arguments[0]
      if (
        ts.isPropertyAccessExpression(expr.expression) &&
        expr.expression.name.text === 'scrollIntoView' &&
        (tabs
          ? enclosingFn(fn) === owner &&
            access(expr.expression.expression, param, 'target')
          : matches(expr.expression.expression, param)) &&
        ts.isObjectLiteralExpression(arg) &&
        arg.properties.length === (tabs ? 3 : 2)
      ) {
        const option = (name, value) =>
          arg.properties.some(
            (p) =>
              ts.isPropertyAssignment(p) &&
              p.name.getText() === name &&
              ts.isStringLiteral(p.initializer) &&
              p.initializer.text === value,
          )
        if (
          option('block', 'nearest') &&
          option('behavior', 'instant') &&
          (!tabs || option('inline', 'nearest'))
        )
          approved.set(expr.expression, 'Element.scrollIntoView')
      }
    }
    visitShell(source)
    return approved
  }
  if (file === 'packages/ui/src/node-flow-parts.tsx') {
    function visit(reveal) {
      if (!ts.isFunctionDeclaration(reveal) || reveal.name?.text !== 'reveal') {
        ts.forEachChild(reveal, visit)
        return
      }
      const owner = enclosingFn(reveal)
      if (
        !owner ||
        !ts.isFunctionDeclaration(owner) ||
        owner.name?.text !== 'FlowFrame' ||
        !reveal.body ||
        reveal.parameters.length !== 1
      )
        return
      const tab = parameter(reveal, 'HTMLButtonElement')
      const [binding, , first, second, move] = reveal.body.statements
      const view = constant(binding)
      const item = constant(first)
      const frame = constant(second)
      if (
        !tab ||
        !flowViewport(view?.initializer, owner, checker) ||
        !call(item?.initializer, tab, 'getBoundingClientRect', 0) ||
        !call(frame?.initializer, view.name, 'getBoundingClientRect', 0) ||
        !move ||
        !ts.isExpressionStatement(move) ||
        !call(move.expression, view.name, 'scrollBy', 2)
      )
        return
      const [horizontal, vertical] = move.expression.arguments
      if (
        !ts.isNumericLiteral(vertical) ||
        vertical.text !== '0' ||
        !ts.isCallExpression(horizontal) ||
        horizontal.arguments.length !== 1 ||
        !ts.isPropertyAccessExpression(horizontal.expression) ||
        horizontal.expression.name.text !== 'round' ||
        !checker
          .getSymbolAtLocation(horizontal.expression.expression)
          ?.valueDeclaration?.getSourceFile()
          .fileName.endsWith('/lib.es5.d.ts')
      )
        return
      const [delta] = horizontal.arguments
      if (
        !ts.isBinaryExpression(delta) ||
        delta.operatorToken.kind !== ts.SyntaxKind.SlashToken ||
        !ts.isNumericLiteral(delta.right) ||
        delta.right.text !== '2' ||
        !ts.isParenthesizedExpression(delta.left)
      )
        return
      let expr = delta.left.expression
      const coordinates = []
      for (const [op, rect, side] of [
        [ts.SyntaxKind.MinusToken, frame, 'right'],
        [ts.SyntaxKind.MinusToken, frame, 'left'],
        [ts.SyntaxKind.PlusToken, item, 'right'],
      ]) {
        if (
          !ts.isBinaryExpression(expr) ||
          expr.operatorToken.kind !== op ||
          !access(expr.right, rect.name, side)
        )
          return
        coordinates.push(expr.right)
        expr = expr.left
      }
      if (!access(expr, item.name, 'left')) return
      for (const n of [...coordinates, expr])
        approved.set(n, 'DOMRectReadOnly.' + n.name.text)
      approved.set(item.initializer.expression, 'Element.getBoundingClientRect')
      approved.set(
        frame.initializer.expression,
        'Element.getBoundingClientRect',
      )
      approved.set(move.expression.expression, 'Element.scrollBy')
    }
    visit(source)
    return approved
  }
  if (file === 'packages/ui/src/board-frame.tsx') {
    for (const fn of source.statements) {
      if (!ts.isFunctionDeclaration(fn) || fn.name?.text !== 'titleClipped')
        continue
      const element = parameter(fn, 'Element')
      const result = fn.body?.statements[0]
      if (!element || !result || !ts.isReturnStatement(result)) continue
      const test = result.expression
      if (
        test &&
        ts.isBinaryExpression(test) &&
        test.operatorToken.kind === ts.SyntaxKind.GreaterThanToken &&
        access(test.left, element, 'scrollHeight') &&
        access(test.right, element, 'clientHeight')
      ) {
        approved.set(test.left, 'Element.scrollHeight')
        approved.set(test.right, 'Element.clientHeight')
      }
    }
    return approved
  }
  if (file === REORDER_GEOMETRY) {
    for (const owner of source.statements) {
      if (!ts.isFunctionDeclaration(owner) || !owner.body) continue
      const receiver = parameter(owner, 'HTMLElement')
      if (!receiver) continue
      if (owner.name?.text === 'rowHeight') {
        const result = owner.body.statements[0]
        if (
          result &&
          ts.isReturnStatement(result) &&
          access(result.expression, receiver, 'offsetHeight')
        )
          approved.set(result.expression, 'HTMLElement.offsetHeight')
      }
      if (owner.name?.text !== 'scrollList') continue
      const [condition, result] = owner.body.statements
      const delta = owner.parameters[1]?.name
      if (
        condition &&
        ts.isIfStatement(condition) &&
        ts.isExpressionStatement(condition.thenStatement) &&
        delta
      ) {
        const move = condition.thenStatement.expression
        if (
          call(move, receiver, 'scrollBy', 2) &&
          ts.isNumericLiteral(move.arguments[0]) &&
          move.arguments[0].text === '0' &&
          matches(move.arguments[1], delta)
        )
          approved.set(move.expression, 'Element.scrollBy')
      }
      if (
        result &&
        ts.isReturnStatement(result) &&
        result.expression &&
        ts.isObjectLiteralExpression(result.expression)
      )
        for (const prop of result.expression.properties)
          if (ts.isPropertyAssignment(prop))
            for (const key of ['scrollTop', 'clientHeight'])
              if (access(prop.initializer, receiver, key))
                approved.set(prop.initializer, 'Element.' + key)
    }
    return approved
  }
  function observerBinding(setup, measure, type) {
    const observer = constant(setup)
    const init = observer?.initializer
    if (
      init &&
      ts.isNewExpression(init) &&
      ts.isIdentifier(init.expression) &&
      init.expression.text === type &&
      checker.getSymbolAtLocation(init.expression)?.declarations?.some(dom) &&
      init.arguments?.length === 1 &&
      matches(init.arguments[0], measure)
    )
      return observer.name
  }
  if (file === 'packages/ui/src/panel-focus.ts') {
    const hook = source.statements.find(
      (s) => ts.isFunctionDeclaration(s) && s.name?.text === 'usePanelFocus',
    )
    const enter = hook?.body?.statements.find(
      (s) => ts.isFunctionDeclaration(s) && s.name?.text === 'enter',
    )
    const event = enter?.parameters[0]?.name
    const first = enter?.body?.statements[0]
    if (event && ts.isIdentifier(event) && first && ts.isIfStatement(first)) {
      const check = first.expression
      if (
        ts.isPrefixUnaryExpression(check) &&
        check.operator === ts.SyntaxKind.ExclamationToken
      ) {
        const hit = check.operand
        if (
          ts.isCallExpression(hit) &&
          ts.isPropertyAccessExpression(hit.expression) &&
          hit.expression.name.text === 'contains' &&
          access(hit.expression.expression, event, 'currentTarget') &&
          hit.arguments.length === 1 &&
          access(hit.arguments[0], event, 'target')
        )
          approved.set(hit.expression, 'Node.contains')
      }
    }
    const owner = source.statements.find(
      (s) => ts.isFunctionDeclaration(s) && s.name?.text === 'watchPanel',
    )
    if (owner?.body?.statements.length !== 6) return approved
    const panel = parameter(owner, 'HTMLElement')
    const focused = parameter(owner, 'HTMLElement', 1)
    const [doc, recover, setup, start, , cleanup] = owner.body.statements
    const page = constant(doc)
    if (
      !panel ||
      !focused ||
      !page ||
      !access(page.initializer, panel, 'ownerDocument') ||
      !ts.isFunctionDeclaration(recover) ||
      !recover.name
    )
      return approved
    const guard = recover.body?.statements[0]
    if (!guard || !ts.isIfStatement(guard)) return approved
    const test = guard.expression
    if (
      !ts.isBinaryExpression(test) ||
      test.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken ||
      !ts.isPrefixUnaryExpression(test.left) ||
      test.left.operator !== ts.SyntaxKind.ExclamationToken ||
      !access(test.left.operand, focused, 'isConnected') ||
      !ts.isBinaryExpression(test.right) ||
      test.right.operatorToken.kind !== ts.SyntaxKind.EqualsEqualsEqualsToken ||
      !access(test.right.left, page.name, 'activeElement') ||
      !access(test.right.right, page.name, 'body')
    )
      return approved
    approved.set(page.initializer, 'Element.ownerDocument')
    approved.set(test.left.operand, 'Node.isConnected')
    approved.set(test.right.left, 'DocumentOrShadowRoot.activeElement')
    approved.set(test.right.right, 'Document.body')
    const observer = observerBinding(setup, recover.name, 'MutationObserver')
    if (
      !observer ||
      !ts.isExpressionStatement(start) ||
      !call(start.expression, observer, 'observe', 2) ||
      !matches(start.expression.arguments[0], panel) ||
      !ts.isReturnStatement(cleanup) ||
      !cleanup.expression ||
      !ts.isArrowFunction(cleanup.expression) ||
      !ts.isBlock(cleanup.expression.body)
    )
      return approved
    const options = start.expression.arguments[1]
    const stop = cleanup.expression.body.statements[0]
    if (
      ts.isObjectLiteralExpression(options) &&
      options.properties.length === 2 &&
      ['childList', 'subtree'].every((name) =>
        options.properties.some(
          (p) =>
            ts.isPropertyAssignment(p) &&
            p.name.getText() === name &&
            p.initializer.kind === ts.SyntaxKind.TrueKeyword,
        ),
      ) &&
      stop &&
      ts.isExpressionStatement(stop) &&
      call(stop.expression, observer, 'disconnect', 0)
    ) {
      approved.set(start.expression.expression, 'MutationObserver.observe')
      approved.set(stop.expression.expression, 'MutationObserver.disconnect')
    }
    return approved
  }
  if (file === 'packages/ui/src/agent-log-size.ts') {
    const owner = source.statements.find(
      (s) => ts.isFunctionDeclaration(s) && s.name?.text === 'watchMessages',
    )
    if (owner?.body?.statements.length !== 4) return approved
    const [map, measure, setup, result] = owner.body.statements
    const listeners = constant(map)
    const init = listeners?.initializer
    if (
      !init ||
      !ts.isNewExpression(init) ||
      !ts.isIdentifier(init.expression) ||
      init.expression.text !== 'Map' ||
      init.arguments?.length !== 0 ||
      !checker
        .getSymbolAtLocation(init.expression)
        ?.valueDeclaration?.getSourceFile()
        .fileName.endsWith('/lib.es2015.collection.d.ts') ||
      !ts.isFunctionDeclaration(measure) ||
      !measure.name ||
      !measure.body ||
      !ts.isReturnStatement(result) ||
      !result.expression ||
      !ts.isFunctionExpression(result.expression)
    )
      return approved
    const observer = observerBinding(setup, measure.name, 'ResizeObserver')
    const watch = result.expression
    const element = parameter(watch, 'HTMLElement')
    const listener = parameter(watch, undefined, 1)
    const [set, add, , cleanup] = watch.body.statements
    const release = cleanupStatements(cleanup)
    if (
      !observer ||
      !element ||
      !listener ||
      watch.body.statements.length !== 4 ||
      release?.length !== 2
    )
      return approved
    const [drop, remove] = release
    for (const [statement, receiver, name, count] of [
      [set, listeners.name, 'set', 2],
      [drop, listeners.name, 'delete', 1],
      [add, observer, 'observe', 1],
      [remove, observer, 'unobserve', 1],
    ])
      if (
        !ts.isExpressionStatement(statement) ||
        !call(statement.expression, receiver, name, count) ||
        !matches(statement.expression.arguments[0], element)
      )
        return approved
    if (!matches(set.expression.arguments[1], listener)) return approved
    const [loop] = measure.body.statements
    if (
      !loop ||
      !ts.isForOfStatement(loop) ||
      !ts.isVariableDeclarationList(loop.initializer) ||
      !measure.parameters[0] ||
      !matches(loop.expression, measure.parameters[0].name) ||
      !ts.isExpressionStatement(loop.statement) ||
      !ts.isCallExpression(loop.statement.expression)
    )
      return approved
    const get = loop.statement.expression.expression
    const entry = loop.initializer.declarations[0]?.name
    if (
      !entry ||
      !call(get, listeners.name, 'get', 1) ||
      !access(get.arguments[0], entry, 'target')
    )
      return approved
    approved.set(get.arguments[0], 'ResizeObserverEntry.target')
    approved.set(add.expression.expression, 'ResizeObserver.observe')
    approved.set(remove.expression.expression, 'ResizeObserver.unobserve')
    return approved
  }
  if (
    file !== BULK_WIDTH &&
    file !== EDGE_SCROLL &&
    file !== GRID_CLIPBOARD &&
    file !== BOARD_DRAG
  )
    return approved
  const edge = file === EDGE_SCROLL
  const fn = source.statements.find(
    (s) =>
      ts.isFunctionDeclaration(s) &&
      s.name?.text ===
        (file === BULK_WIDTH ? 'watchWidth' : edge ? 'position' : 'listen'),
  )
  if (!fn?.body || !fn.parameters.length) return approved
  function access(node, id, name) {
    return (
      node &&
      ts.isPropertyAccessExpression(node) &&
      !node.questionDotToken &&
      node.name.text === name &&
      matches(node.expression, id)
    )
  }
  function call(node, id, name, count) {
    return (
      node &&
      ts.isCallExpression(node) &&
      !node.questionDotToken &&
      access(node.expression, id, name) &&
      node.arguments.length === count
    )
  }
  function constant(statement) {
    if (
      statement &&
      ts.isVariableStatement(statement) &&
      statement.declarationList.flags & ts.NodeFlags.Const &&
      statement.declarationList.declarations.length === 1
    )
      return statement.declarationList.declarations[0]
  }
  function parameter(owner, type, index = 0) {
    const param = owner.parameters[index]
    if (
      param &&
      (!type ||
        (param.type &&
          checker.getTypeAtLocation(param.type).symbol?.name === type))
    ) {
      const sym = directParam(param.name, owner, checker)
      if (sym && !isReassigned(sym, owner, checker)) return param.name
    }
  }
  if (file === BOARD_DRAG) {
    const card = parameter(fn, 'HTMLElement')
    const [handler, add, cleanup] = fn.body.statements
    const release = cleanupStatements(cleanup)
    const dragging = parameter(fn, undefined, 1)
    if (
      !card ||
      !dragging ||
      fn.parameters.length !== 2 ||
      fn.body.statements.length !== 3 ||
      !ts.isFunctionDeclaration(handler) ||
      !handler.name ||
      handler.parameters.length !== 1 ||
      handler.body?.statements.length !== 1 ||
      isReassigned(checker.getSymbolAtLocation(handler.name), fn, checker) ||
      release?.length !== 1
    )
      return approved
    const event = parameter(handler, 'TouchEvent')
    const [guard] = handler.body.statements
    if (
      !event ||
      !ts.isIfStatement(guard) ||
      !ts.isCallExpression(guard.expression) ||
      guard.expression.questionDotToken ||
      !matches(guard.expression.expression, dragging) ||
      guard.expression.arguments.length ||
      guard.elseStatement ||
      !ts.isExpressionStatement(guard.thenStatement) ||
      !call(guard.thenStatement.expression, event, 'preventDefault', 0)
    )
      return approved
    const [remove] = release
    for (const [statement, name, count] of [
      [add, 'addEventListener', 3],
      [remove, 'removeEventListener', 2],
    ]) {
      if (!ts.isExpressionStatement(statement)) return approved
      const expr = statement.expression
      if (
        !call(expr, card, name, count) ||
        !ts.isStringLiteral(expr.arguments[0]) ||
        expr.arguments[0].text !== 'touchmove' ||
        !matches(expr.arguments[1], handler.name)
      )
        return approved
    }
    const options = add.expression.arguments[2]
    if (
      !ts.isObjectLiteralExpression(options) ||
      options.properties.length !== 1
    )
      return approved
    const [passive] = options.properties
    if (
      !ts.isPropertyAssignment(passive) ||
      !ts.isIdentifier(passive.name) ||
      passive.name.text !== 'passive' ||
      passive.initializer.kind !== ts.SyntaxKind.FalseKeyword
    )
      return approved
    approved.set(add.expression.expression, 'HTMLElement.addEventListener')
    approved.set(
      remove.expression.expression,
      'HTMLElement.removeEventListener',
    )
    approved.set(
      guard.thenStatement.expression.expression,
      'Event.preventDefault',
    )
    return approved
  }
  if (file === BULK_WIDTH) {
    const receiver = parameter(fn, 'HTMLElement')
    const [measure, initial, setup, observe, cleanup] = fn.body.statements
    if (
      !receiver ||
      !measure ||
      !ts.isFunctionDeclaration(measure) ||
      !measure.name ||
      !measure.body ||
      !initial ||
      !ts.isExpressionStatement(initial) ||
      !ts.isCallExpression(initial.expression) ||
      !matches(initial.expression.expression, measure.name)
    )
      return approved
    const rect = constant(measure.body.statements[0])
    const observer = observerBinding(setup, measure.name, 'ResizeObserver')
    if (
      !rect ||
      !call(rect.initializer, receiver, 'getBoundingClientRect', 0) ||
      !observer
    )
      return approved
    if (
      !observe ||
      !ts.isExpressionStatement(observe) ||
      !call(observe.expression, observer, 'observe', 1) ||
      !matches(observe.expression.arguments[0], receiver) ||
      !cleanup ||
      !ts.isReturnStatement(cleanup) ||
      !cleanup.expression ||
      !ts.isArrowFunction(cleanup.expression) ||
      !ts.isBlock(cleanup.expression.body)
    )
      return approved
    const [disconnect] = cleanup.expression.body.statements
    if (
      !disconnect ||
      !ts.isExpressionStatement(disconnect) ||
      !call(disconnect.expression, observer, 'disconnect', 0)
    )
      return approved
    approved.set(rect.initializer.expression, 'Element.getBoundingClientRect')
    approved.set(observe.expression.expression, 'ResizeObserver.observe')
    approved.set(disconnect.expression.expression, 'ResizeObserver.disconnect')
    function readWidth(node) {
      if (access(node, rect.name, 'width') && !isWriteTarget(node))
        approved.set(node, 'DOMRect.width')
      ts.forEachChild(node, readWidth)
    }
    readWidth(measure.body)
    return approved
  }
  const [binding, handler, ...registrations] = fn.body.statements
  const cleanup = registrations.pop()
  const receiver = parameter(fn, edge ? 'HTMLElement' : 'HTMLTableElement')
  const target = constant(binding)
  if (!receiver || !target) return approved
  if (edge) {
    if (!call(target.initializer, receiver, 'getBoundingClientRect', 0))
      return approved
    approved.set(target.initializer.expression, 'Element.getBoundingClientRect')
    function coordinate(n) {
      for (const side of ['left', 'top'])
        if (access(n, target.name, side) && !isWriteTarget(n))
          approved.set(n, 'DOMRectReadOnly.' + side)
      ts.forEachChild(n, coordinate)
    }
    coordinate(fn.body)
    return approved
  }
  const release = cleanupStatements(cleanup)
  if (
    !access(target.initializer, receiver, 'ownerDocument') ||
    !handler ||
    !ts.isFunctionDeclaration(handler) ||
    !handler.body ||
    !handler.name ||
    registrations.length !== 3 ||
    release?.length !== 3 ||
    isReassigned(checker.getSymbolAtLocation(handler.name), fn, checker)
  )
    return approved
  const event = parameter(handler, 'ClipboardEvent')
  const [guard, transfer] = handler.body.statements
  const data = constant(transfer)
  if (
    !event ||
    !data ||
    !access(data.initializer, event, 'clipboardData') ||
    !guard ||
    !ts.isIfStatement(guard) ||
    !ts.isBinaryExpression(guard.expression) ||
    !access(guard.expression.left, target.name, 'activeElement') ||
    guard.expression.operatorToken.kind !==
      ts.SyntaxKind.ExclamationEqualsEqualsToken ||
    !matches(guard.expression.right, receiver) ||
    !ts.isReturnStatement(guard.thenStatement) ||
    guard.thenStatement.expression ||
    guard.elseStatement
  )
    return approved
  const listeners = new Map()
  for (const [index, type] of ['copy', 'cut', 'paste'].entries()) {
    for (const [statement, name] of [
      [registrations[index], 'addEventListener'],
      [release[index], 'removeEventListener'],
    ]) {
      if (!ts.isExpressionStatement(statement)) return approved
      const expr = statement.expression
      if (
        !call(expr, target.name, name, 2) ||
        !ts.isStringLiteral(expr.arguments[0]) ||
        expr.arguments[0].text !== type ||
        !matches(expr.arguments[1], handler.name)
      )
        return approved
      listeners.set(expr.expression, 'Document.' + name)
    }
  }
  for (const [node, name] of listeners) approved.set(node, name)
  approved.set(target.initializer, 'Element.ownerDocument')
  approved.set(guard.expression.left, 'DocumentOrShadowRoot.activeElement')
  approved.set(data.initializer, 'ClipboardEvent.clipboardData')
  function inspect(expr) {
    if (ts.isFunctionLike(expr)) return
    if (access(expr, event, 'type') && !isWriteTarget(expr))
      approved.set(expr, 'Event.type')
    if (access(expr, data.name, 'types') && !isWriteTarget(expr))
      approved.set(expr, 'DataTransfer.types')
    if (call(expr, event, 'preventDefault', 0))
      approved.set(expr.expression, 'Event.preventDefault')
    if (
      (call(expr, data.name, 'setData', 2) ||
        call(expr, data.name, 'getData', 1)) &&
      ts.isStringLiteral(expr.arguments[0]) &&
      ['text/plain', 'text/html', 'application/x-aster-cells+json'].includes(
        expr.arguments[0].text,
      )
    )
      approved.set(expr.expression, 'DataTransfer.' + expr.expression.name.text)
    ts.forEachChild(expr, inspect)
  }
  inspect(handler.body)
  return approved
}

// Match only the exact pan-bridge shape by TypeScript symbol identity.
function collectPanBridge(file, source, checker) {
  const approved = new Map()
  if (file !== PAN_BRIDGE) return approved
  const bridges = []
  function inspectFn(fn) {
    if (!fn.body) return
    const adds = [],
      removes = [],
      scrolls = []
    let invalid = false
    function walk(node) {
      if (ts.isPropertyAccessExpression(node) && !ts.isOptionalChain(node)) {
        const name = node.name.text
        if (name === 'addEventListener') adds.push(node)
        else if (name === 'removeEventListener') removes.push(node)
        else if (name === 'scrollLeft') scrolls.push(node)
      } else if (ts.isElementAccessExpression(node)) {
        const arg = node.argumentExpression
        if (
          ts.isStringLiteral(arg)
            ? PAN_MEMBERS.has(arg.text)
            : !ts.isNumericLiteral(arg)
        )
          invalid = true
      } else if (
        ts.isBindingElement(node) &&
        ts.isObjectBindingPattern(node.parent)
      ) {
        const prop = (
          node.propertyName?.expression ??
          node.propertyName ??
          node.name
        ).text
        if (PAN_MEMBERS.has(prop)) invalid = true
      }
      ts.forEachChild(node, walk)
    }
    walk(fn.body)
    if (
      invalid ||
      adds.length !== 1 ||
      removes.length !== 1 ||
      scrolls.length !== 1
    )
      return
    const [addMember] = adds
    const [removeMember] = removes
    const [scrollMember] = scrolls
    const addCall = addMember.parent
    if (
      !ts.isCallExpression(addCall) ||
      ts.isOptionalChain(addCall) ||
      addCall.expression !== addMember ||
      addCall.arguments.length !== 3 ||
      enclosingFn(addCall) !== fn
    )
      return
    const surfaceSym = directParam(addMember.expression, fn, checker)
    if (!surfaceSym) return
    const [addEvent, addHandler, addOptions] = addCall.arguments
    if (
      !ts.isStringLiteral(addEvent) ||
      addEvent.text !== 'wheel' ||
      !ts.isIdentifier(addHandler) ||
      !isPassiveOnly(addOptions)
    )
      return
    const handlerSym = checker.getSymbolAtLocation(addHandler)
    if (!handlerSym || handlerSym.declarations?.length !== 1) return
    const [handlerDecl] = handlerSym.declarations
    if (
      !ts.isFunctionDeclaration(handlerDecl) ||
      !handlerDecl.body ||
      enclosingFn(handlerDecl) !== fn
    )
      return
    const removeCall = removeMember.parent
    const release = cleanupStatements(fn.body.statements?.at(-1))
    if (
      release?.length !== 1 ||
      !ts.isExpressionStatement(release[0]) ||
      release[0].expression !== removeCall ||
      !ts.isCallExpression(removeCall) ||
      ts.isOptionalChain(removeCall) ||
      removeCall.expression !== removeMember ||
      removeCall.arguments.length !== 2
    )
      return
    if (
      !ts.isIdentifier(removeMember.expression) ||
      checker.getSymbolAtLocation(removeMember.expression) !== surfaceSym
    )
      return
    const [removeEvent, removeHandler] = removeCall.arguments
    if (
      !ts.isStringLiteral(removeEvent) ||
      removeEvent.text !== 'wheel' ||
      !ts.isIdentifier(removeHandler) ||
      checker.getSymbolAtLocation(removeHandler) !== handlerSym
    )
      return
    if (enclosingFn(scrollMember) !== handlerDecl) return
    const stripSym = directParam(scrollMember.expression, fn, checker)
    if (!stripSym || stripSym === surfaceSym) return
    const assign = scrollMember.parent
    if (
      !ts.isBinaryExpression(assign) ||
      assign.operatorToken.kind !== ts.SyntaxKind.PlusEqualsToken ||
      assign.left !== scrollMember ||
      !ts.isExpressionStatement(assign.parent)
    )
      return
    if (
      isReassigned(surfaceSym, fn, checker) ||
      isReassigned(stripSym, fn, checker) ||
      isReassigned(handlerSym, fn, checker)
    )
      return
    bridges.push([
      [addMember, 'add'],
      [removeMember, 'remove'],
      [scrollMember, 'scrollLeft'],
    ])
  }
  function visitFns(node) {
    if (ts.isFunctionLike(node)) inspectFn(node)
    ts.forEachChild(node, visitFns)
  }
  visitFns(source)
  if (bridges.length === 1)
    for (const [node, kind] of bridges[0]) approved.set(node, kind)
  return approved
}

function panBridgeMember(approved, member, key) {
  const kind = approved.get(member)
  if (kind === 'add')
    return /^(?:EventTarget|Element|HTMLElement)\.addEventListener$/.test(key)
  if (kind === 'remove')
    return /^(?:EventTarget|Element|HTMLElement)\.removeEventListener$/.test(
      key,
    )
  if (kind === 'scrollLeft') return key === 'Element.scrollLeft'
  return false
}

function collectReducedMotion(file, source, checker) {
  const approved = new Map()
  if (file !== MOTION_FILE) return approved
  const subscribers = []
  const readers = []

  function isGlobalWindow(node) {
    if (!ts.isIdentifier(node) || node.text !== 'window') return false
    const sym = checker.getSymbolAtLocation(node)
    return Boolean(sym?.declarations?.some(dom))
  }

  function isReducedMotionCall(call, matchMember) {
    if (
      !ts.isCallExpression(call) ||
      ts.isOptionalChain(call) ||
      call.expression !== matchMember ||
      call.typeArguments ||
      call.arguments.length !== 1 ||
      !isGlobalWindow(matchMember.expression)
    )
      return false
    const [arg] = call.arguments
    return ts.isStringLiteral(arg) && arg.text === REDUCED_MOTION_QUERY
  }

  function constQuerySymbol(matchCall, fn) {
    const decl = matchCall.parent
    if (
      !ts.isVariableDeclaration(decl) ||
      decl.initializer !== matchCall ||
      !ts.isIdentifier(decl.name) ||
      decl.type ||
      !ts.isVariableDeclarationList(decl.parent) ||
      (decl.parent.flags & ts.NodeFlags.Const) === 0 ||
      decl.parent.declarations.length !== 1 ||
      enclosingFn(decl) !== fn
    )
      return undefined
    const sym = checker.getSymbolAtLocation(decl.name)
    if (!sym || sym.declarations?.length !== 1) return undefined
    if (isReassigned(sym, fn, checker)) return undefined
    return sym
  }

  function handlerTarget(id, fn) {
    const paramSym = directParam(id, fn, checker)
    if (paramSym) {
      if (isReassigned(paramSym, fn, checker)) return undefined
      return { sym: paramSym, decl: undefined }
    }
    if (!ts.isIdentifier(id)) return undefined
    const sym = checker.getSymbolAtLocation(id)
    if (!sym || sym.declarations?.length !== 1) return undefined
    const [decl] = sym.declarations
    if (
      !ts.isFunctionDeclaration(decl) ||
      !decl.body ||
      enclosingFn(decl) !== fn ||
      isReassigned(sym, fn, checker)
    )
      return undefined
    return { sym, decl }
  }

  function inspectFn(fn) {
    if (!fn.body) return
    const matchAccesses = [],
      matchesAccesses = [],
      adds = [],
      removes = []
    let invalid = false
    function walk(node) {
      if (ts.isPropertyAccessExpression(node) && !ts.isOptionalChain(node)) {
        const name = node.name.text
        if (name === 'matchMedia') matchAccesses.push(node)
        else if (name === 'matches') matchesAccesses.push(node)
        else if (name === 'addEventListener') adds.push(node)
        else if (name === 'removeEventListener') removes.push(node)
        else if (MOTION_MEMBERS.has(name)) invalid = true
      } else if (
        ts.isPropertyAccessExpression(node) &&
        ts.isOptionalChain(node)
      ) {
        if (MOTION_MEMBERS.has(node.name.text)) invalid = true
      } else if (ts.isElementAccessExpression(node)) {
        const arg = node.argumentExpression
        if (
          ts.isStringLiteral(arg)
            ? MOTION_MEMBERS.has(arg.text)
            : !ts.isNumericLiteral(arg)
        )
          invalid = true
      } else if (
        ts.isBindingElement(node) &&
        ts.isObjectBindingPattern(node.parent)
      ) {
        const prop = (
          node.propertyName?.expression ??
          node.propertyName ??
          node.name
        ).text
        if (MOTION_MEMBERS.has(prop)) invalid = true
      }
      ts.forEachChild(node, walk)
    }
    walk(fn.body)
    if (invalid || matchAccesses.length !== 1) return
    const [matchMember] = matchAccesses
    const matchCall = matchMember.parent
    if (
      !isReducedMotionCall(matchCall, matchMember) ||
      enclosingFn(matchCall) !== fn
    )
      return

    if (adds.length === 0 && removes.length === 0) {
      if (matchesAccesses.length !== 1) return
      const [matchesMember] = matchesAccesses
      if (enclosingFn(matchesMember) !== fn || isWriteTarget(matchesMember))
        return
      if (matchesMember.expression !== matchCall) {
        const querySym = constQuerySymbol(matchCall, fn)
        if (
          !querySym ||
          !ts.isIdentifier(matchesMember.expression) ||
          checker.getSymbolAtLocation(matchesMember.expression) !== querySym
        )
          return
      }
      readers.push([
        [matchMember, 'matchMedia'],
        [matchesMember, 'matches'],
      ])
      return
    }

    if (adds.length !== 1 || removes.length !== 1 || matchesAccesses.length > 1)
      return
    const querySym = constQuerySymbol(matchCall, fn)
    if (!querySym) return
    if (matchesAccesses.length === 1) {
      const [matchesMember] = matchesAccesses
      if (
        isWriteTarget(matchesMember) ||
        !ts.isIdentifier(matchesMember.expression) ||
        checker.getSymbolAtLocation(matchesMember.expression) !== querySym
      )
        return
    }
    const [addMember] = adds
    const [removeMember] = removes
    const addCall = addMember.parent
    const removeCall = removeMember.parent
    if (
      !ts.isCallExpression(addCall) ||
      ts.isOptionalChain(addCall) ||
      addCall.expression !== addMember ||
      addCall.typeArguments ||
      addCall.arguments.length !== 2 ||
      enclosingFn(addCall) !== fn ||
      !ts.isIdentifier(addMember.expression) ||
      checker.getSymbolAtLocation(addMember.expression) !== querySym
    )
      return
    const [addEvent, addHandler] = addCall.arguments
    if (!ts.isStringLiteral(addEvent) || addEvent.text !== 'change') return
    const handler = handlerTarget(addHandler, fn)
    if (!handler) return
    if (
      !ts.isCallExpression(removeCall) ||
      ts.isOptionalChain(removeCall) ||
      removeCall.expression !== removeMember ||
      removeCall.typeArguments ||
      removeCall.arguments.length !== 2 ||
      (handler.decl !== undefined && isWithin(removeCall, handler.decl)) ||
      !ts.isIdentifier(removeMember.expression) ||
      checker.getSymbolAtLocation(removeMember.expression) !== querySym
    )
      return
    const [removeEvent, removeHandler] = removeCall.arguments
    if (
      !ts.isStringLiteral(removeEvent) ||
      removeEvent.text !== 'change' ||
      !ts.isIdentifier(removeHandler) ||
      checker.getSymbolAtLocation(removeHandler) !== handler.sym
    )
      return
    const entries = [
      [matchMember, 'matchMedia'],
      [addMember, 'add'],
      [removeMember, 'remove'],
    ]
    if (matchesAccesses.length === 1)
      entries.push([matchesAccesses[0], 'matches'])
    subscribers.push(entries)
  }

  function visitFns(node) {
    if (ts.isFunctionLike(node)) inspectFn(node)
    ts.forEachChild(node, visitFns)
  }
  visitFns(source)
  if (subscribers.length === 1)
    for (const [node, kind] of subscribers[0]) approved.set(node, kind)
  if (readers.length === 1)
    for (const [node, kind] of readers[0]) approved.set(node, kind)
  return approved
}

function reducedMotionMember(approved, member, key) {
  const kind = approved.get(member)
  if (kind === 'matchMedia') return key === 'Window.matchMedia'
  if (kind === 'matches') return key === 'MediaQueryList.matches'
  if (kind === 'add')
    return /^(?:EventTarget|MediaQueryList)\.addEventListener$/.test(key)
  if (kind === 'remove')
    return /^(?:EventTarget|MediaQueryList)\.removeEventListener$/.test(key)
  return false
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
      /^packages\/(grid|timeline|board|calendar)\/src\//.test(file) &&
      !/\.worker\.|\/workers?\//.test(file)
    const restricted = !ui && !grants[file]
    const allowed =
      grants[file]?.split(' ') ??
      (ui && file !== PAN_BRIDGE
        ? [
            'HTMLOrSVGElement.focus',
            'Element.setPointerCapture',
            'Element.releasePointerCapture',
            'Element.hasPointerCapture',
          ]
        : [])
    const receivers = new Map(),
      issues = new Map(),
      styles = new Set(),
      grid = gridMembers(file, source, checker),
      panBridge = collectPanBridge(file, source, checker),
      reducedMotion = collectReducedMotion(file, source, checker)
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
        if (grid.get(n) === key) continue
        if (
          file === 'packages/ui/src/pane-focus.ts' &&
          key === 'Element.toggleAttribute' &&
          paneFocusMark(n, checker)
        )
          continue
        if (
          file === 'packages/ui/src/textarea.tsx' &&
          key === 'HTMLTextAreaElement.value' &&
          ts.isPropertyAccessExpression(n) &&
          ts.isPropertyAccessExpression(n.expression) &&
          n.expression.name.text === 'currentTarget' &&
          textareaChange(n, checker)
        )
          continue
        if (
          file === 'packages/ui/src/field.tsx' &&
          key === 'ParentNode.querySelector' &&
          ts.isPropertyAccessExpression(n) &&
          ts.isCallExpression(n.parent) &&
          n.parent.expression === n &&
          n.parent.arguments.length === 1 &&
          ts.isStringLiteral(n.parent.arguments[0]) &&
          n.parent.arguments[0].text ===
            'input:not([type="hidden"]):enabled, textarea:enabled, button:enabled' &&
          editorRef(n.expression, checker) &&
          at(n.expression).getSymbol()?.name === 'HTMLDivElement'
        )
          continue
        // The declaration is shared with shadow roots, but the helpers read only the document of the input.
        if (
          file === INPUT_FOCUS &&
          key === 'DocumentOrShadowRoot.activeElement' &&
          ts.isPropertyAccessExpression(n) &&
          at(n.expression)
            .getSymbol()
            ?.declarations?.some(
              (decl) =>
                dom(decl) &&
                ts.isInterfaceDeclaration(decl) &&
                decl.name.text === 'Document',
            )
        )
          continue
        if (panBridgeMember(panBridge, n, key)) continue
        if (reducedMotionMember(reducedMotion, n, key)) continue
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
