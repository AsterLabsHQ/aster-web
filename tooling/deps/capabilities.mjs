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

  ['packages/ui/src/choice-search.ts', ['AbortController']],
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

export function formHandler(file, tag, name) {
  return (
    (file === 'packages/ui/src/textarea.tsx' &&
      tag === 'textarea' &&
      name === 'onChange') ||
    (file === 'packages/ui/src/field.tsx' &&
      tag === 'div' &&
      [
        'onFocus',
        'onBlur',
        'onKeyDownCapture',
        'onPointerDownCapture',
      ].includes(name))
  )
}

const formTags = new Map([
  ['packages/ui/src/breadcrumb.tsx', ['ol', 'li']],
  ['packages/ui/src/field.tsx', ['dl', 'dt', 'dd']],
  ['packages/ui/src/textarea.tsx', ['textarea']],
  ['packages/ui/src/block.tsx', ['h3']],
  ['apps/storybook/src/field.stories.tsx', ['a']],
])

export function skipHref(file, value) {
  return (
    file === 'packages/ui/src/app-shell.tsx' &&
    value?.type === 'TemplateLiteral' &&
    value.expressions.length === 1 &&
    value.expressions[0].type === 'Identifier' &&
    value.quasis[0].value.cooked === '#' &&
    value.quasis[1].value.cooked === ''
  )
}

function shellLink(file, opening, { binding, declaration }) {
  const attributes = new Map()
  for (const attr of opening.attributes) {
    const name = attr.name?.name
    if (
      !name ||
      attributes.has(name) ||
      name === 'role' ||
      name === 'tabIndex' ||
      uiHandlers.has(name)
    )
      return false
    attributes.set(name, attr.value?.expression)
  }
  const href = attributes.get('href')
  if (skipHref(file, href)) return !attributes.has('onClick')
  if (
    file !== 'packages/ui/src/app-rail.tsx' &&
    file !== 'packages/ui/src/sidebar.tsx'
  )
    return false
  const click = attributes.get('onClick')
  const helper = binding(click?.callee)
  return (
    href?.type === 'MemberExpression' &&
    !href.computed &&
    href.property.name === 'href' &&
    declaration(href.object) !== undefined &&
    click?.type === 'CallExpression' &&
    helper?.from === './nav-target' &&
    helper.name === 'followLink' &&
    declaration(click.arguments[0]) === declaration(href.object)
  )
}

export function timelineHandler(file, tag, name) {
  return (
    file === 'packages/ui/src/timeline-parts.tsx' &&
    ((tag === 'table' && name === 'onBlur') ||
      (tag === 'td' && name === 'onPointerLeave'))
  )
}

function cardList(opening, { parent, binding }, file) {
  const plan = file === 'packages/ui/src/agent-plan.tsx'
  if (!plan && file !== 'packages/ui/src/node-card.tsx') return false
  const container = plan ? 'ol' : 'ul'
  const tag = opening.name.name
  if (tag !== container && tag !== 'li') return false
  let list = opening
  if (tag === 'li') {
    list = undefined
    for (let n = parent(parent(opening)); n; n = parent(n)) {
      if (n.type !== 'JSXElement') continue
      const part = n.openingElement
      const ref = binding(part.name)
      if (ref?.from === 'react' && ref.name === 'Fragment') continue
      list = part
      break
    }
  }
  if (
    list?.name.name !== container ||
    !list.attributes.some((a) =>
      plan
        ? a.name?.name === 'aria-label'
        : a.name?.name === 'data-node-owners' && a.value?.value === '',
    )
  )
    return false
  let owner = parent(list)
  while (owner && !isFn(owner)) owner = parent(owner)
  return (
    owner?.type === 'FunctionDeclaration' &&
    owner.id?.name === (plan ? 'AgentPlan' : 'NodeOwners') &&
    parent(owner)?.type === 'ExportNamedDeclaration'
  )
}

function panelFocus(opening, attr, { parent, binding, declaration }) {
  const name = attr.name.name
  if (name !== 'onFocusCapture' && name !== 'onBlurCapture') return false
  let owner = parent(opening)
  while (owner && !isFn(owner)) owner = parent(owner)
  if (
    owner?.type !== 'FunctionDeclaration' ||
    owner.id?.name !== 'AgentRunPanel' ||
    parent(owner)?.type !== 'ExportNamedDeclaration' ||
    !opening.attributes.some(
      (a) => a.name?.name === 'data-agent-run' && a.value?.value === '',
    )
  )
    return false
  const handler = name === 'onFocusCapture' ? 'enter' : 'leave'
  return owner.body.body.some(
    (statement) =>
      statement.type === 'VariableDeclaration' &&
      statement.kind === 'const' &&
      statement.declarations.some(({ id, init }) => {
        if (id.type !== 'ObjectPattern' || init?.type !== 'CallExpression')
          return false
        const hook = binding(init.callee)
        return (
          hook?.from === './panel-focus' &&
          hook.name === 'usePanelFocus' &&
          id.properties.some(
            (p) =>
              p.type === 'Property' &&
              !p.computed &&
              p.key.name === handler &&
              p.value.type === 'Identifier' &&
              p.value.start === declaration(attr.value?.expression),
          )
        )
      }),
  )
}

function scopeInput(opening, attr, { parent, declaration }) {
  const event = attr.name.name
  if (event !== 'onPointerDownCapture' && event !== 'onKeyDownCapture')
    return false
  const root = parent(opening)
  let statement = parent(root)
  while (statement?.type === 'ParenthesizedExpression')
    statement = parent(statement)
  const owner = parent(parent(statement))
  if (
    statement?.type !== 'ReturnStatement' ||
    owner?.type !== 'FunctionDeclaration' ||
    owner.id?.name !== 'Scope' ||
    parent(owner)?.type !== 'ExportNamedDeclaration'
  )
    return false
  const name = event === 'onPointerDownCapture' ? 'pointerDown' : 'keyDown'
  const fn = owner.body.body.find(
    (node) => node.type === 'FunctionDeclaration' && node.id.name === name,
  )
  return !!fn && declaration(attr.value?.expression) === fn.id.start
}

function headerTabFocus(opening, attr, { parent, declaration }) {
  if (
    attr.name.name !== 'onFocus' ||
    !opening.attributes.some(
      (a) => a.name?.name === 'data-header-tabs' && a.value?.value === '',
    )
  )
    return false
  let owner = parent(opening)
  while (owner && !isFn(owner)) owner = parent(owner)
  if (owner?.type !== 'FunctionDeclaration' || owner.id?.name !== 'PageHeader')
    return false
  const handler = owner.body.body.find(
    (n) => n.type === 'FunctionDeclaration' && n.id.name === 'revealTab',
  )
  return !!handler && declaration(attr.value?.expression) === handler.id.start
}

function boardListAttribute(opening, attr, { parent, declaration }) {
  let owner = parent(opening)
  while (owner && !isFn(owner)) owner = parent(owner)
  if (
    owner?.type === 'FunctionDeclaration' &&
    owner.id?.name === 'BoardFrame' &&
    parent(owner)?.type === 'ExportNamedDeclaration' &&
    opening.attributes.some((a) => a.name?.name === 'data-aster-scroll') &&
    (attr.name.name === 'onContextMenu' || attr.name.name === 'onPointerLeave')
  ) {
    const name = attr.name.name === 'onContextMenu' ? 'context' : 'track'
    const handler = owner.body.body.find(
      (n) => n.type === 'FunctionDeclaration' && n.id.name === name,
    )
    return !!handler && declaration(attr.value?.expression) === handler.id.start
  }
  if (
    owner?.type === 'FunctionDeclaration' &&
    owner.id?.name === 'Card' &&
    parent(owner)?.type === 'Program' &&
    attr.name.name === 'onContextMenu' &&
    opening.attributes.some((a) => a.name?.name === 'data-board-card')
  ) {
    const handler = owner.body.body.find(
      (n) => n.type === 'FunctionDeclaration' && n.id.name === 'context',
    )
    return !!handler && declaration(attr.value?.expression) === handler.id.start
  }
  if (
    owner?.type !== 'FunctionDeclaration' ||
    owner.id?.name !== 'WindowPart' ||
    parent(owner)?.type !== 'Program'
  )
    return false
  const part = owner.params[0]
  const member = (node, key) =>
    part?.type === 'Identifier' &&
    node?.type === 'MemberExpression' &&
    !node.computed &&
    node.property.name === key &&
    declaration(node.object) === part.start
  if (
    !opening.attributes.some(
      (a) => a.name?.name === 'role' && member(a.value?.expression, 'role'),
    ) ||
    !opening.attributes.some((a) => a.name?.name === 'data-board-list')
  )
    return false
  const name = attr.name.name
  const value = attr.value?.expression
  if (name === 'tabIndex')
    return (
      value?.type === 'ConditionalExpression' &&
      member(value.test, 'active') &&
      value.consequent.value === 0 &&
      value.alternate.type === 'UnaryExpression' &&
      value.alternate.operator === '-' &&
      value.alternate.argument.value === 1
    )
  return (name === 'onFocus' || name === 'onBlur') && member(value, name)
}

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

const MOTION_FILE = 'packages/ui/src/motion.ts'
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const MOTION_DENIED = new Set([
  'matchMedia',
  'matches',
  'addEventListener',
  'removeEventListener',
  'addListener',
  'removeListener',
  'onchange',
])

function isFn(node) {
  return [
    'FunctionDeclaration',
    'FunctionExpression',
    'ArrowFunctionExpression',
  ].includes(node?.type)
}

function widthObserver(file, program, { global, declaration }) {
  const messages = file === 'packages/ui/src/agent-log-size.ts'
  if (!messages && file !== 'packages/ui/src/bulk-width.ts') return
  const wrapper = program.body.find(
    (n) =>
      n.type === 'ExportNamedDeclaration' &&
      n.declaration?.type === 'FunctionDeclaration' &&
      n.declaration.id?.name === (messages ? 'watchMessages' : 'watchWidth'),
  )
  if (!wrapper) return
  const statements = wrapper.declaration.body.body
  const measure = statements[messages ? 1 : 0]
  const setup = statements[2]
  const ctor = setup?.declarations?.[0]?.init
  if (
    measure?.type === 'FunctionDeclaration' &&
    measure.id &&
    setup?.kind === 'const' &&
    ctor?.type === 'NewExpression' &&
    ctor.callee.type === 'Identifier' &&
    global(ctor.callee) === 'ResizeObserver' &&
    ctor.arguments.length === 1 &&
    ctor.arguments[0].type === 'Identifier' &&
    declaration(ctor.arguments[0]) === measure.id.start
  )
    return ctor.callee
}

function pasteGlobals(file, program, { global }) {
  const approved = new Set()
  if (file === 'packages/grid/src/paste-job.ts') {
    visit(program, (node) => {
      if (
        node.type !== 'NewExpression' ||
        node.arguments.length !== 2 ||
        node.callee.type !== 'Identifier' ||
        global(node.callee) !== 'Worker'
      )
        return
      const [url, options] = node.arguments
      if (
        url.type !== 'NewExpression' ||
        url.callee.type !== 'Identifier' ||
        global(url.callee) !== 'URL' ||
        url.arguments.length !== 2
      )
        return
      const [entry, base] = url.arguments
      const mode = options.properties?.[0]
      if (
        entry.type === 'Literal' &&
        entry.value === './worker/entry.ts' &&
        base.type === 'MemberExpression' &&
        base.object.type === 'MetaProperty' &&
        base.object.meta.name === 'import' &&
        !base.computed &&
        key(base) === 'url' &&
        options.type === 'ObjectExpression' &&
        options.properties.length === 1 &&
        mode.type === 'Property' &&
        key(mode) === 'type' &&
        mode.value.type === 'Literal' &&
        mode.value.value === 'module'
      ) {
        approved.add(node.callee)
        approved.add(url.callee)
      }
    })
  }
  if (file === 'packages/grid/src/worker/entry.ts') {
    visit(program, (node) => {
      if (
        node.type !== 'CallExpression' ||
        node.callee.type !== 'Identifier' ||
        node.optional
      )
        return
      const name = global(node.callee)
      if (
        (name === 'postMessage' && node.arguments.length === 1) ||
        (name === 'addEventListener' &&
          node.arguments.length === 2 &&
          node.arguments[0].type === 'Literal' &&
          node.arguments[0].value === 'message')
      )
        approved.add(node.callee)
    })
  }
  return approved
}

// The scheduler returns a cancellation function for the same request.
function schedulerGlobals(file, program, { global, declaration }) {
  const frame = file === 'packages/ui/src/edge-scroll.ts'
  const board = file === 'packages/ui/src/board-drag.ts'
  const shortDelay =
    file === 'packages/grid/src/paste-status.ts' ||
    file === 'packages/ui/src/use-delayed-value.ts'
  if (
    !frame &&
    !board &&
    !shortDelay &&
    file !== 'apps/storybook/src/view-query-server.ts' &&
    file !== 'packages/ui/src/range-announcement.ts'
  )
    return
  const fn = program.body.find(
    (node) =>
      node.type === 'FunctionDeclaration' &&
      node.id?.name === (frame ? 'nextFrame' : 'afterPause'),
  )
  if (
    fn?.params.length !== 1 ||
    fn.params[0].type !== 'Identifier' ||
    fn.body?.body.length !== 2
  )
    return
  const [binding, result] = fn.body.body
  if (
    binding.type !== 'VariableDeclaration' ||
    binding.kind !== 'const' ||
    binding.declarations.length !== 1 ||
    result.type !== 'ReturnStatement' ||
    result.argument?.type !== 'ArrowFunctionExpression' ||
    result.argument.params.length !== 0 ||
    result.argument.body.type !== 'BlockStatement' ||
    result.argument.body.body.length !== 1 ||
    result.argument.body.body[0].type !== 'ExpressionStatement'
  )
    return
  const [{ id, init }] = binding.declarations
  const cancel = result.argument.body.body[0].expression
  if (
    id.type !== 'Identifier' ||
    init?.type !== 'CallExpression' ||
    init.optional ||
    cancel.type !== 'CallExpression' ||
    cancel.optional ||
    init.callee.type !== 'Identifier' ||
    cancel.callee.type !== 'Identifier' ||
    global(init.callee) !== (frame ? 'requestAnimationFrame' : 'setTimeout') ||
    global(cancel.callee) !==
      (frame ? 'cancelAnimationFrame' : 'clearTimeout') ||
    init.arguments.length !== (frame ? 1 : 2) ||
    (!frame &&
      (init.arguments[1].type !== 'Literal' ||
        init.arguments[1].value !== (board ? 600 : shortDelay ? 300 : 400))) ||
    init.arguments[0].type !== 'Identifier' ||
    declaration(init.arguments[0]) !== fn.params[0].start ||
    cancel.arguments.length !== 1 ||
    cancel.arguments[0].type !== 'Identifier' ||
    declaration(cancel.arguments[0]) !== id.start
  )
    return
  return new Set([init.callee, cancel.callee])
}

function boardExit(file, program, { global, declaration }) {
  if (file !== 'packages/ui/src/board-drag.ts') return
  const fn = program.body.find(
    (n) => n.type === 'FunctionDeclaration' && n.id.name === 'onWindowExit',
  )
  if (
    !fn ||
    fn.params.length !== 1 ||
    fn.params[0].type !== 'Identifier' ||
    fn.body.body.length !== 2
  )
    return
  const [first, last] = fn.body.body
  const cleanup = last.argument
  if (
    first.type !== 'ExpressionStatement' ||
    last.type !== 'ReturnStatement' ||
    cleanup?.type !== 'ArrowFunctionExpression' ||
    cleanup.params.length ||
    cleanup.body.type !== 'BlockStatement' ||
    cleanup.body.body.length !== 1 ||
    cleanup.body.body[0].type !== 'ExpressionStatement'
  )
    return
  const calls = [first.expression, cleanup.body.body[0].expression]
  for (const [index, call] of calls.entries()) {
    if (
      call?.type !== 'CallExpression' ||
      call.optional ||
      call.callee.type !== 'Identifier' ||
      global(call.callee) !==
        (index ? 'removeEventListener' : 'addEventListener') ||
      call.arguments.length !== 2 ||
      call.arguments[0].value !== 'blur' ||
      call.arguments[1].type !== 'Identifier' ||
      declaration(call.arguments[1]) !== fn.params[0].start
    )
      return
  }
  return new Set(calls.map((call) => call.callee))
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

function collectReducedMotion(file, program, { declaration, global, parent }) {
  const windows = new Set()
  const members = new Set()
  if (file !== MOTION_FILE) return { windows, members }
  const enclosingFn = (node) => {
    for (let cur = parent(node); cur; cur = parent(cur))
      if (isFn(cur)) return cur
  }
  const isWithin = (node, ancestor) => {
    for (let cur = node; cur; cur = parent(cur))
      if (cur === ancestor) return true
    return false
  }
  const isMutated = (declPos, root) => {
    let mutated = false
    visit(root, (n) => {
      if (mutated || n.type !== 'Identifier' || declaration(n) !== declPos)
        return
      const p = parent(n)
      if (
        (p?.type === 'AssignmentExpression' && p.left === n) ||
        (p?.type === 'UpdateExpression' && p.argument === n)
      )
        mutated = true
    })
    return mutated
  }
  const isStringLiteral = (node, expected) =>
    node?.type === 'Literal' &&
    typeof node.value === 'string' &&
    node.value === expected
  const isReducedMotionCall = (call, matchMember) =>
    call?.type === 'CallExpression' &&
    call.callee === matchMember &&
    !call.optional &&
    parent(call)?.type !== 'ChainExpression' &&
    call.arguments.length === 1 &&
    matchMember.object?.type === 'Identifier' &&
    global(matchMember.object) === 'window' &&
    isStringLiteral(call.arguments[0], REDUCED_MOTION_QUERY)
  const constQueryDecl = (matchCall, fn) => {
    const decl = parent(matchCall)
    const list = parent(decl)
    if (
      decl?.type !== 'VariableDeclarator' ||
      decl.init !== matchCall ||
      decl.id?.type !== 'Identifier' ||
      list?.type !== 'VariableDeclaration' ||
      list.kind !== 'const' ||
      list.declarations.length !== 1 ||
      enclosingFn(list) !== fn
    )
      return undefined
    const pos = decl.id.start
    if (isMutated(pos, fn.body)) return undefined
    return pos
  }
  const handlerTarget = (id, fn, fns) => {
    if (id?.type !== 'Identifier') return undefined
    const pos = declaration(id)
    if (pos === undefined) return undefined
    if (fn.params.some((p) => p.type === 'Identifier' && p.start === pos)) {
      if (isMutated(pos, fn.body)) return undefined
      return { pos, fnDecl: undefined }
    }
    const fnDecl = fns.get(pos)
    if (!fnDecl?.body || isMutated(pos, fn.body)) return undefined
    return { pos, fnDecl }
  }

  const subscribers = []
  const readers = []
  visit(program, (fn) => {
    if (!isFn(fn) || !fn.body) return
    const matchAccesses = [],
      matchesAccesses = [],
      adds = [],
      removes = [],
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
              : typeof prop === 'string' && MOTION_DENIED.has(prop)
          )
            invalid = true
        } else if (node.optional) {
          if (typeof prop === 'string' && MOTION_DENIED.has(prop))
            invalid = true
        } else {
          if (prop === 'matchMedia') matchAccesses.push(node)
          else if (prop === 'matches') matchesAccesses.push(node)
          else if (prop === 'addEventListener') adds.push(node)
          else if (prop === 'removeEventListener') removes.push(node)
          else if (MOTION_DENIED.has(prop)) invalid = true
        }
      } else if (
        node.type === 'Property' &&
        parent(node)?.type === 'ObjectPattern' &&
        MOTION_DENIED.has(key(node))
      ) {
        invalid = true
      }
    })
    if (invalid || matchAccesses.length !== 1) return
    const [matchMember] = matchAccesses
    const matchCall = parent(matchMember)
    if (
      !isReducedMotionCall(matchCall, matchMember) ||
      enclosingFn(matchCall) !== fn
    )
      return

    if (adds.length === 0 && removes.length === 0) {
      if (matchesAccesses.length !== 1) return
      const [matchesMember] = matchesAccesses
      const mp = parent(matchesMember)
      if (
        enclosingFn(matchesMember) !== fn ||
        mp?.type === 'ChainExpression' ||
        (mp?.type === 'AssignmentExpression' && mp.left === matchesMember) ||
        (mp?.type === 'UpdateExpression' && mp.argument === matchesMember)
      )
        return
      if (matchesMember.object !== matchCall) {
        const queryPos = constQueryDecl(matchCall, fn)
        if (
          queryPos === undefined ||
          matchesMember.object?.type !== 'Identifier' ||
          declaration(matchesMember.object) !== queryPos
        )
          return
      }
      readers.push({
        win: matchMember.object,
        nodes: [matchMember, matchesMember],
      })
      return
    }

    if (adds.length !== 1 || removes.length !== 1 || matchesAccesses.length > 1)
      return
    const queryPos = constQueryDecl(matchCall, fn)
    if (queryPos === undefined) return
    if (matchesAccesses.length === 1) {
      const [matchesMember] = matchesAccesses
      const mp = parent(matchesMember)
      if (
        mp?.type === 'ChainExpression' ||
        (mp?.type === 'AssignmentExpression' && mp.left === matchesMember) ||
        (mp?.type === 'UpdateExpression' && mp.argument === matchesMember) ||
        matchesMember.object?.type !== 'Identifier' ||
        declaration(matchesMember.object) !== queryPos
      )
        return
    }
    const [addMember] = adds
    const [removeMember] = removes
    const addCall = parent(addMember)
    const removeCall = parent(removeMember)
    if (
      addCall?.type !== 'CallExpression' ||
      addCall.callee !== addMember ||
      addCall.optional ||
      parent(addCall)?.type === 'ChainExpression' ||
      addCall.arguments.length !== 2 ||
      enclosingFn(addCall) !== fn ||
      addMember.object?.type !== 'Identifier' ||
      declaration(addMember.object) !== queryPos
    )
      return
    const [addEvent, addHandler] = addCall.arguments
    if (!isStringLiteral(addEvent, 'change')) return
    const handler = handlerTarget(addHandler, fn, fns)
    if (!handler) return
    if (
      removeCall?.type !== 'CallExpression' ||
      removeCall.callee !== removeMember ||
      removeCall.optional ||
      parent(removeCall)?.type === 'ChainExpression' ||
      removeCall.arguments.length !== 2 ||
      (handler.fnDecl && isWithin(removeCall, handler.fnDecl)) ||
      removeMember.object?.type !== 'Identifier' ||
      declaration(removeMember.object) !== queryPos
    )
      return
    const [removeEvent, removeHandler] = removeCall.arguments
    if (
      !isStringLiteral(removeEvent, 'change') ||
      removeHandler?.type !== 'Identifier' ||
      declaration(removeHandler) !== handler.pos
    )
      return
    subscribers.push({
      win: matchMember.object,
      nodes: [matchMember, addMember, removeMember, ...matchesAccesses],
    })
  })
  if (subscribers.length === 1) {
    windows.add(subscribers[0].win)
    for (const node of subscribers[0].nodes) members.add(node)
  }
  if (readers.length === 1) {
    windows.add(readers[0].win)
    for (const node of readers[0].nodes) members.add(node)
  }
  return { windows, members }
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
const linkTags = new Set(['defs', 'marker', 'polygon', 'circle'])

export function isDependencyPath(value, { declaration, parent }) {
  if (
    value?.type !== 'MemberExpression' ||
    value.computed ||
    value.property.name !== 'd' ||
    value.object.type !== 'Identifier'
  )
    return false
  let owner = parent(value)
  while (owner && !isFn(owner)) owner = parent(owner)
  if (
    owner?.type !== 'FunctionDeclaration' ||
    owner.id?.name !== 'DependencyPath' ||
    parent(owner)?.type !== 'Program'
  )
    return false
  const line = owner.params[0]?.properties?.find(
    (p) => p.type === 'Property' && !p.computed && p.key.name === 'line',
  )?.value
  return line?.type === 'Identifier' && declaration(value.object) === line.start
}

function linkAttribute(tag, attr, bindings, markerUrl) {
  const name = attr.name.name
  const value = attr.value?.expression ?? attr.value
  if (tag === 'marker') {
    if (name === 'orient') return value?.value === 'auto'
    if (name === 'markerUnits') return value?.value === 'userSpaceOnUse'
    if (name === 'refX') return value?.value === 1 || value?.value === 3
    if (name === 'refY')
      return value?.value === 3 || value?.value === 3.5 || value?.value === 4
    return (
      ['markerHeight', 'markerWidth'].includes(name) &&
      (value?.value === 6 || value?.value === 7)
    )
  }
  if (tag === 'polygon')
    return name === 'points' && value?.value === '0,0 7,3.5 0,7'
  if (tag === 'circle')
    return name === 'cx' || name === 'cy'
      ? value?.value === 3
      : name === 'r' && value?.value === 2
  if (tag !== 'path') return false
  if (name === 'd') return isDependencyPath(value, bindings)
  if (name === 'strokeDasharray')
    return (
      value?.type === 'ConditionalExpression' &&
      value.consequent.value === '4 3' &&
      bindings.global(value.alternate) === 'undefined'
    )
  return (
    (name === 'markerStart' || name === 'markerEnd') &&
    markerUrl !== undefined &&
    value?.type === 'CallExpression' &&
    value.callee.type === 'Identifier' &&
    bindings.declaration(value.callee) === markerUrl
  )
}

export function capabilities(source, owner, receivers) {
  const brand = brandAttributes(source)
  const ui = owner === 'ui' && source.file.startsWith('packages/ui/src/')
  function permits(tag, name, value) {
    if (tag === undefined) return name !== 'as' && name !== 'asChild'
    if (name === 'lang' && owner === 'storybook') return true
    if (ui && (name === 'translate' || uiHandlers.has(name))) return true
    if (ui && tag === 'table' && name === 'onFocus') return true
    if (ui && tag === 'div' && name === 'onScrollCapture') return true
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
  const observer = widthObserver(file, program, bindings)
  const paste = pasteGlobals(file, program, bindings)
  const exit = boardExit(file, program, bindings)
  const schedule = schedulerGlobals(file, program, bindings)
  const reducedMotion = collectReducedMotion(file, program, bindings)
  const links = ui && file === 'packages/ui/src/timeline-links.tsx'
  const markerUrl = program.body.find(
    (n) => n.type === 'FunctionDeclaration' && n.id?.name === 'markerUrl',
  )?.id.start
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
      if (
        name === 'globalThis' &&
        file === 'apps/storybook/src/render-counts.ts'
      ) {
        let access = parent
        while (unwrap(access) === n) access = bindings.parent(access)
        if (
          access?.type === 'MemberExpression' &&
          unwrap(access.object) === n &&
          !access.computed &&
          key(access) === 'rowCalls'
        )
          return
      }
      if (name === 'window' && reducedMotion.windows.has(n)) return
      if (n === observer || paste.has(n) || exit?.has(n) || schedule?.has(n))
        return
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
      const motionApproved = reducedMotion.members.has(n)
      if (
        dynamic(n) ||
        (file === PAN_BRIDGE && PAN_DENIED.has(key(n)) && !panApproved) ||
        (file === MOTION_FILE &&
          MOTION_DENIED.has(key(n)) &&
          !motionApproved) ||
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
      ((file === PAN_BRIDGE && PAN_DENIED.has(key(n))) ||
        (file === MOTION_FILE && MOTION_DENIED.has(key(n)))) &&
      n.type === 'Property' &&
      parent?.type === 'ObjectPattern'
    )
      deny(n)
    if (n.type === 'JSXOpeningElement') {
      const tag =
        receivers?.get(n.start) ??
        (/^[a-z]/.test(n.name.name) ? n.name.name : constant(n.name)?.value)
      const navigation =
        tag === 'a' && n.name.name === 'a' && shellLink(file, n, bindings)
      if (tag !== undefined) {
        const grant = tags.get(tag)
        const list =
          ui &&
          file === 'packages/ui/src/timeline-parts.tsx' &&
          tag === n.name.name &&
          (tag === 'ul' || tag === 'li' || tag === 'del' || tag === 'ins')
        if (
          !navigation &&
          !(tag === n.name.name && formTags.get(file)?.includes(tag)) &&
          !(ui && tag === n.name.name && cardList(n, bindings, file)) &&
          !list &&
          grant !== '*' &&
          !(ui && grant === owner) &&
          !(links && tag === n.name.name && linkTags.has(tag))
        )
          return deny(n)
      }
      for (const attr of n.attributes) {
        if (brand.has(attr)) continue
        if (navigation && ['href', 'onClick'].includes(attr.name.name)) continue
        if (
          file === 'apps/storybook/src/field.stories.tsx' &&
          tag === 'a' &&
          attr.name?.name === 'href' &&
          attr.value?.value === '#release-plan'
        )
          continue
        if (
          links &&
          tag === n.name.name &&
          attr.type === 'JSXAttribute' &&
          linkAttribute(tag, attr, bindings, markerUrl)
        )
          continue
        if (
          ui &&
          tag === n.name.name &&
          attr.type === 'JSXAttribute' &&
          ((file === 'packages/ui/src/agent-run-panel.tsx' &&
            tag === 'section' &&
            panelFocus(n, attr, bindings)) ||
            (file === 'packages/ui/src/scope.tsx' &&
              tag === 'div' &&
              scopeInput(n, attr, bindings)) ||
            (file === 'packages/ui/src/board-parts.tsx' &&
              tag === 'div' &&
              boardListAttribute(n, attr, bindings)) ||
            (file === 'packages/ui/src/page-header.tsx' &&
              tag === 'div' &&
              headerTabFocus(n, attr, bindings)) ||
            timelineHandler(file, tag, attr.name.name) ||
            formHandler(file, tag, attr.name.name) ||
            (file === 'packages/ui/src/textarea.tsx' &&
              tag === 'textarea' &&
              ['placeholder', 'readOnly'].includes(attr.name.name)))
        )
          continue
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
