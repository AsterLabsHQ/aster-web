import { fields, key, scope, visit, unwrap } from '../conflicts/scope.mjs'

const builtins = new Set(
  'undefined NaN Infinity Array BigInt Boolean Date Error AggregateError TypeError RangeError JSON Math Map Number Promise RegExp Set String Symbol WeakMap WeakSet Intl'.split(
    ' ',
  ),
)
const adapters = new Map([
  [
    'packages/transport/src/index.ts',
    ['fetch', 'Headers', 'TextDecoder', 'AbortSignal'],
  ],
  [
    'packages/platform/src/browser.ts',
    ['document', 'location', 'history', 'window', 'console', 'URLSearchParams'],
  ],

  ['packages/platform/src/index.ts', ['AbortController']],
  ['apps/storybook/src/foundation.stories.tsx', ['getComputedStyle']],
])
const tags = new Map([
  ...'main div section nav header footer aside p span h1 h2 output label input button form svg path'
    .split(' ')
    .map((tag) => [tag, '*']),
  ...'table thead tbody tr th td'.split(' ').map((tag) => [tag, 'ui']),
])
const attributes = new Set(
  'className id role type value disabled htmlFor autoComplete name ref'.split(
    ' ',
  ),
)
const safe = (name) =>
  attributes.has(name) || /^(?:aria|data)-[\w-]+$/.test(name)
export const uiHandlers = new Set(
  'onKeyDown onPointerDown onPointerMove onPointerUp onPointerCancel onLostPointerCapture'.split(
    ' ',
  ),
)

const PAN_BRIDGE = 'packages/ui/src/pan-bridge.ts'
const PAN_MEMBERS = new Set([
  'addEventListener',
  'removeEventListener',
  'scrollLeft',
])
const PAN_DENIED = new Set([
  'addEventListener',
  'removeEventListener',
  'scrollLeft',
  'target',
  'preventDefault',
])

function isFn(node) {
  return [
    'FunctionDeclaration',
    'FunctionExpression',
    'ArrowFunctionExpression',
  ].includes(node?.type)
}

function collectPanBridge(file, program, { declaration, parent }) {
  const approved = new Set()
  if (file !== PAN_BRIDGE) return approved
  const enclosingFn = (node) => {
    for (let cur = parent(node); cur; cur = parent(cur))
      if (isFn(cur)) return cur
  }
  const isWithin = (node, ancestor) => {
    for (let cur = node; cur; cur = parent(cur))
      if (cur === ancestor) return true
    return false
  }
  const directParam = (id, ownerFn) => {
    if (id?.type !== 'Identifier') return
    const decl = declaration(id)
    if (decl === undefined) return
    if (ownerFn.params.some((p) => p.type === 'Identifier' && p.start === decl))
      return decl
  }
  const isPassiveOnly = (arg) => {
    if (arg?.type !== 'ObjectExpression' || arg.properties.length !== 1)
      return false
    const [prop] = arg.properties
    return (
      prop.type === 'Property' &&
      !prop.computed &&
      !prop.shorthand &&
      prop.kind === 'init' &&
      key(prop) === 'passive' &&
      prop.value?.type === 'Literal' &&
      prop.value.value === true
    )
  }
  const bridges = []
  visit(program, (fn) => {
    if (!isFn(fn) || !fn.body) return
    const adds = [],
      removes = [],
      scrolls = [],
      fns = new Map()
    let invalid = false
    visit(fn.body, (node) => {
      if (
        node.type === 'FunctionDeclaration' &&
        node.id &&
        enclosingFn(node) === fn
      )
        fns.set(node.id.start, node)
      if (node.type === 'MemberExpression') {
        const prop = key(node)
        if (node.computed) {
          if (
            prop === undefined
              ? true
              : typeof prop === 'string' && PAN_MEMBERS.has(prop)
          )
            invalid = true
        } else if (!node.optional) {
          if (prop === 'addEventListener') adds.push(node)
          else if (prop === 'removeEventListener') removes.push(node)
          else if (prop === 'scrollLeft') scrolls.push(node)
        }
      } else if (
        node.type === 'Property' &&
        parent(node)?.type === 'ObjectPattern' &&
        PAN_MEMBERS.has(key(node))
      ) {
        invalid = true
      }
    })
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
    const addCall = parent(addMember)
    if (
      addCall?.type !== 'CallExpression' ||
      addCall.callee !== addMember ||
      addCall.optional ||
      parent(addCall)?.type === 'ChainExpression' ||
      addCall.arguments.length !== 3 ||
      enclosingFn(addCall) !== fn
    )
      return
    const surfaceDecl = directParam(addMember.object, fn)
    if (surfaceDecl === undefined) return
    const [addEvent, addHandler, addOptions] = addCall.arguments
    if (
      addEvent.type !== 'Literal' ||
      addEvent.value !== 'wheel' ||
      addHandler.type !== 'Identifier' ||
      !isPassiveOnly(addOptions)
    )
      return
    const handlerDeclPos = declaration(addHandler)
    const handlerFn = fns.get(handlerDeclPos)
    if (!handlerFn?.body) return
    const removeCall = parent(removeMember)
    if (
      removeCall?.type !== 'CallExpression' ||
      removeCall.callee !== removeMember ||
      removeCall.optional ||
      parent(removeCall)?.type === 'ChainExpression' ||
      removeCall.arguments.length !== 2 ||
      isWithin(removeCall, handlerFn)
    )
      return
    if (
      removeMember.object.type !== 'Identifier' ||
      declaration(removeMember.object) !== surfaceDecl
    )
      return
    const [removeEvent, removeHandler] = removeCall.arguments
    if (
      removeEvent.type !== 'Literal' ||
      removeEvent.value !== 'wheel' ||
      removeHandler.type !== 'Identifier' ||
      declaration(removeHandler) !== handlerDeclPos
    )
      return
    if (
      parent(scrollMember)?.type === 'ChainExpression' ||
      enclosingFn(scrollMember) !== handlerFn
    )
      return
    const stripDecl = directParam(scrollMember.object, fn)
    if (stripDecl === undefined || stripDecl === surfaceDecl) return
    const assign = parent(scrollMember)
    if (
      assign?.type !== 'AssignmentExpression' ||
      assign.operator !== '+=' ||
      assign.left !== scrollMember ||
      parent(assign)?.type !== 'ExpressionStatement'
    )
      return
    bridges.push([addMember, removeMember, scrollMember])
  })
  if (bridges.length === 1) for (const node of bridges[0]) approved.add(node)
  return approved
}

// Paint can load a URL. Only the exported mark can use these literal SVG fields.
const drawing = new Map([
  ['svg', new Map([['viewBox', /^0 0 40 40$/]])],
  [
    'path',
    new Map([
      ['d', /^M[0-9mMhvVlL .,-]+$/],
      ['stroke', /^currentColor$/],
      ['strokeWidth', /^4$/],
      ['strokeLinecap', /^round$/],
    ]),
  ],
])
export function brandAttributes({ file, program }) {
  const allowed = new Set()
  if (file !== 'packages/ui/src/controls.tsx') return allowed
  const brand = program.body.find(
    (n) =>
      n.type === 'ExportNamedDeclaration' &&
      n.declaration?.type === 'FunctionDeclaration' &&
      n.declaration.id?.name === 'Brand',
  )?.declaration
  const svg = unwrap(
    brand?.body.body.find((n) => n.type === 'ReturnStatement')?.argument,
  )
  if (svg?.openingElement?.name.name !== 'svg') return allowed
  for (const node of [svg, ...svg.children]) {
    const tag = node === svg ? 'svg' : 'path'
    if (node.openingElement?.name.name !== tag) continue
    for (const attr of node.openingElement.attributes) {
      if (
        attr.value?.type === 'Literal' &&
        drawing.get(tag).get(attr.name.name)?.test(attr.value.value)
      )
        allowed.add(attr)
    }
  }
  return allowed
}

export function writes(file, { global, local, parent }) {
  // Never let an unchecked writer escape through an alias, computed name or call wrapper.
  function allowedObject(n) {
    const member = parent(n)
    if (member.type !== 'MemberExpression' || member.object !== n) return false
    const call = parent(member)
    if (call.type !== 'CallExpression' || call.callee !== member) return false
    const method = key(member)
    if (method === 'freeze' && file === 'packages/transport/src/index.ts')
      return true
    if (
      ['keys', 'values', 'entries', 'fromEntries', 'hasOwn', 'is'].includes(
        method,
      )
    )
      return true
    return (
      ['assign', 'defineProperty', 'defineProperties'].includes(method) &&
      local(call.arguments[0])?.type === 'ObjectExpression'
    )
  }

  function dynamic(n) {
    if (!n.computed || key(n) !== undefined || global(n.object) === 'Object')
      return false
    if (['ObjectExpression', 'ArrayExpression'].includes(local(n.object)?.type))
      return false
    if (
      file === 'packages/transport/src/index.ts' &&
      ['VariableDeclarator', 'Property'].includes(parent(n).type)
    )
      return false
    return n.object.property?.type !== 'PrivateIdentifier'
  }

  return { allowedObject, dynamic }
}
export function capabilities(source, owner, receivers) {
  const brand = brandAttributes(source)
  const ui = owner === 'ui' && source.file.startsWith('packages/ui/src/')
  function permits(tag, name, value) {
    if (tag === undefined) return name !== 'as' && name !== 'asChild'
    if (name === 'lang' && owner === 'storybook') return true
    if (ui && (name === 'translate' || uiHandlers.has(name))) return true
    if (ui && tag === 'table' && name === 'onFocus') return true
    if (ui && name === 'tabIndex')
      return (
        (value?.type === 'Literal' && value.value === 0) ||
        (value?.type === 'UnaryExpression' &&
          value.operator === '-' &&
          value.argument.type === 'Literal' &&
          value.argument.value === 1)
      )
    return safe(name) && (name !== 'ref' || ui)
  }
  const { file, program, report } = source
  const bindings = scope(source)
  const { global, local, spread, constant } = bindings
  const { allowedObject, dynamic } = writes(file, bindings)
  const panBridge = collectPanBridge(file, program, bindings)
  const grants = adapters.get(file)
  const pure = ['worker', 'model', 'fields', 'view-model'].includes(owner)
  const seen = new Set()
  function deny(n, id = 'ARCH-NETWORK') {
    if (!seen.has(n.start))
      report(n, id, 'Use a reviewed adapter or a local value')
    seen.add(n.start)
  }
  visit(program, (n, parent) => {
    if (n.type === 'Identifier' || n.type === 'JSXIdentifier') {
      const name = global(n)
      if (!name || builtins.has(name) || grants?.includes(name)) return
      if (name === 'Object' && allowedObject(n)) return
      if (pure) return deny(n, 'ARCH-PURE')
      if (name === 'Worker' || name === 'SharedWorker')
        return deny(n, 'ARCH-WORKER')
      deny(n)
    }
    if (
      n.type === 'MemberExpression' &&
      file !== 'packages/platform/src/browser.ts'
    ) {
      const panApproved = panBridge.has(n)
      if (
        dynamic(n) ||
        (file === PAN_BRIDGE && PAN_DENIED.has(key(n)) && !panApproved) ||
        (((parent.type === 'AssignmentExpression' && parent.left === n) ||
          (parent.type === 'UpdateExpression' && parent.argument === n)) &&
          !panApproved &&
          n.property.type !== 'PrivateIdentifier' &&
          n.object.type !== 'ThisExpression' &&
          local(n.object)?.type !== 'ObjectExpression')
      )
        deny(n)
    }
    if (
      file === PAN_BRIDGE &&
      n.type === 'Property' &&
      parent?.type === 'ObjectPattern' &&
      PAN_DENIED.has(key(n))
    )
      deny(n)
    if (n.type === 'JSXOpeningElement') {
      const tag =
        receivers?.get(n.start) ??
        (/^[a-z]/.test(n.name.name) ? n.name.name : constant(n.name)?.value)
      if (tag !== undefined) {
        const grant = tags.get(tag)
        if (grant !== '*' && !(ui && grant === owner)) return deny(n)
      }
      for (const attr of n.attributes) {
        if (brand.has(attr)) continue
        const entries =
          attr.type === 'JSXSpreadAttribute'
            ? fields(spread(attr.argument))
            : [[attr.name.name, attr.value?.expression]]
        if (
          !entries ||
          ![...entries].every(([name, value]) => permits(tag, name, value))
        )
          return deny(n)
      }
    }
  })
}
