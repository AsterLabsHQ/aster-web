import {
  propertyBinding,
  fields,
  key,
  scope,
  visit,
  unwrap,
} from '../conflicts/scope.mjs'

const builtins = new Set(
  'undefined NaN Infinity Array BigInt Boolean Date Error AggregateError TypeError RangeError JSON Math Map Number Promise RegExp Set String Symbol WeakMap WeakSet Intl'.split(
    ' ',
  ),
)
const adapters = new Map([
  [
    'packages/transport/src/index.ts',
    ['fetch', 'Headers', 'TextDecoder', 'AbortSignal', 'URLSearchParams'],
  ],
  // A form with a file goes out.
  ['packages/transport/src/form.ts', ['Blob', 'FormData']],
  [
    'packages/platform/src/browser.ts',
    'document location history window console crypto navigator URLSearchParams'.split(
      ' ',
    ),
  ],

  // The bytes of a file go to the storage, and people see how many are out.
  [
    'packages/transport/src/bytes.ts',
    ['crypto', 'Uint8Array', 'AbortSignal', 'XMLHttpRequest', 'Blob'],
  ],
  // A file that the server wrote goes to the downloads.
  ['packages/platform/src/save-file.ts', ['document', 'URL']],
  // The theme and the density of this browser.
  ['packages/platform/src/kept.ts', ['localStorage']],
  ['packages/ui/src/choice-search.ts', ['AbortController']],
  ['packages/editor/src/dom.ts', ['DOMRect']],
  ['packages/platform/src/resource-owner.ts', ['AbortController']],
  ['apps/storybook/src/foundation.stories.tsx', ['getComputedStyle']],
])
const tags = new Map([
  ...'main div section nav header footer aside p span h1 h2 output fieldset label input button form svg path'
    .split(' ')
    .map((tag) => [tag, '*']),
  ...'table thead tbody tr th td'.split(' ').map((tag) => [tag, 'ui']),
])
const attributes = new Set(
  'className id role type value disabled htmlFor autoComplete name ref scope'.split(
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
    (file === 'packages/ui/src/progress-bar.tsx' &&
      tag === 'progress' &&
      name === 'max') ||
    (file === 'packages/ui/src/file-input.tsx' &&
      ((tag === 'input' && ['onChange', 'multiple', 'hidden'].includes(name)) ||
        (tag === 'div' &&
          ['onDragEnter', 'onDragLeave', 'onDragOver', 'onDrop'].includes(
            name,
          )))) ||
    (file === 'packages/ui/src/entry-parts.tsx' &&
      tag === 'form' &&
      ['onSubmit', 'method'].includes(name)) ||
    ([
      'packages/ui/src/form-dialog.tsx',
      'packages/ui/src/page-form.tsx',
    ].includes(file) &&
      tag === 'form' &&
      name === 'onSubmit') ||
    (file === 'packages/ui/src/text-edit.tsx' &&
      tag === 'div' &&
      name === 'onBlur') ||
    (['packages/ui/src/field.tsx', 'packages/ui/src/text-section.tsx'].includes(
      file,
    ) &&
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
  ['packages/ui/src/comment-thread.tsx', ['article', 'ol', 'li']],
  ['packages/ui/src/file-list.tsx', ['ul', 'li']],
  ['packages/ui/src/place-list.tsx', ['ul', 'li']],
  ['packages/ui/src/page-sections.tsx', ['ul', 'li']],
  ['packages/ui/src/notice-list.tsx', ['ul', 'li']],
  ['packages/ui/src/member-list.tsx', ['ul', 'li']],
  ['packages/ui/src/action-list.tsx', ['ul', 'li']],
  ['packages/ui/src/field.tsx', ['dl', 'dt', 'dd']],
  ['packages/ui/src/textarea.tsx', ['textarea']],
  ['packages/ui/src/progress-bar.tsx', ['progress']],
  ['packages/ui/src/block.tsx', ['h3']],
  [
    'packages/ui/src/text-parts.tsx',
    'blockquote ol ul li strong em del br hr pre code h4 h5 h6'.split(' '),
  ],
  ['apps/storybook/src/field.stories.tsx', ['a']],
])

function enclosingFn(node, parent) {
  for (let cur = parent(node); cur; cur = parent(cur)) if (isFn(cur)) return cur
}

export function component(
  node,
  parent,
  name,
  container = 'ExportNamedDeclaration',
) {
  const fn = enclosingFn(node, parent)
  if (
    fn?.type === 'FunctionDeclaration' &&
    fn.id?.name === name &&
    parent(fn)?.type === container
  )
    return fn
}

function unique(opening, name, { spread }) {
  let result
  for (const a of opening.attributes) {
    if (a.type === 'JSXSpreadAttribute') {
      if (fields(spread(a.argument))?.has(name) !== false) return
    } else if (a.name.name === name) {
      if (result) return
      result = a
    }
  }
  return result
}

export function skipHref(file, value, bindings) {
  if (
    file !== 'packages/ui/src/app-shell.tsx' ||
    value?.type !== 'TemplateLiteral' ||
    value.expressions.length !== 1 ||
    value.quasis[0].value.cooked !== '#' ||
    value.quasis[1].value.cooked !== ''
  )
    return false
  const { parent, direct, declaration } = bindings
  const shell = component(value, parent, 'AppShell')
  if (!shell) return false
  const mains = []
  visit(shell.body, (n) => {
    if (
      n.type === 'JSXOpeningElement' &&
      n.name.name === 'main' &&
      enclosingFn(n, parent) === shell
    )
      mains.push(n)
  })
  return (
    mains.length === 1 &&
    direct(
      value.expressions[0],
      declaration(unique(mains[0], 'id', bindings)?.value?.expression),
    )
  )
}

// The only link that leads out of the app. The reader of the text has already
// refused every address that is not http, https or mailto.
export function textLink(file, opening, bindings) {
  const owner = component(opening, bindings.parent, 'TextLink')
  const value = (name) => unique(opening, name, bindings)?.value
  return (
    file === 'packages/ui/src/text-parts.tsx' &&
    !!owner &&
    opening.attributes.length === 4 &&
    bindings.direct(
      value('href')?.expression,
      propertyBinding(owner.params[0], 'href'),
    ) &&
    value('target')?.value === '_blank' &&
    value('rel')?.value === 'noopener noreferrer nofollow' &&
    value('className')?.type === 'Literal'
  )
}

// A file of the storage, at an address that the server signed. The storage learns nothing of
// the page that shows it.
const viewedFiles = new Map([
  [
    'ViewedImage',
    { tag: 'img', label: 'alt', handlers: ['onLoad', 'onError'] },
  ],
  ['ViewedDocument', { tag: 'iframe', label: 'title', handlers: ['onLoad'] }],
])
function viewedFile(file, opening, bindings) {
  if (file !== 'packages/ui/src/file-viewer.tsx') return false
  return [...viewedFiles].some(([name, { tag, label, handlers }]) => {
    const owner = component(opening, bindings.parent, name, 'Program')
    const value = (name) => unique(opening, name, bindings)?.value
    const own = (attribute, prop) =>
      bindings.direct(
        value(attribute)?.expression,
        propertyBinding(owner.params[0], prop),
      )
    return (
      !!owner &&
      opening.name.name === tag &&
      opening.attributes.length === handlers.length + 4 &&
      own('src', 'url') &&
      own(label, 'name') &&
      value('referrerPolicy')?.value === 'no-referrer' &&
      handlers.every((handler) => value(handler)) &&
      !!value('className')
    )
  })
}

// A numbered list of a comment starts where its text says.
function listStart(file, opening, attr, bindings) {
  const owner = component(opening, bindings.parent, 'TextList')
  return (
    file === 'packages/ui/src/text-parts.tsx' &&
    !!owner &&
    opening.name.name === 'ol' &&
    attr.name?.name === 'start' &&
    bindings.direct(
      attr.value?.expression,
      propertyBinding(owner.params[0], 'start'),
    )
  )
}

function shellLink(file, opening, bindings) {
  const { binding, direct, declaration } = bindings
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
  if (skipHref(file, href, bindings)) return !attributes.has('onClick')
  if (
    file !== 'packages/ui/src/action-list.tsx' &&
    file !== 'packages/ui/src/app-rail.tsx' &&
    file !== 'packages/ui/src/place-list.tsx' &&
    file !== 'packages/ui/src/page-sections.tsx' &&
    file !== 'packages/ui/src/notice-list.tsx' &&
    file !== 'packages/ui/src/search-dialog.tsx' &&
    file !== 'packages/ui/src/sidebar.tsx'
  )
    return false
  const click = attributes.get('onClick')
  const helper = binding(click?.callee)
  return (
    href?.type === 'MemberExpression' &&
    !href.computed &&
    href.property.name === 'href' &&
    click?.type === 'CallExpression' &&
    helper?.from === './nav-target' &&
    helper.name === 'followLink' &&
    click.arguments.length === 2 &&
    direct(click.arguments[0], declaration(href.object))
  )
}

export function timelineHandler(file, tag, name) {
  return (
    (file === 'packages/ui/src/timeline-pane.tsx' &&
      tag === 'table' &&
      name === 'onBlur') ||
    (file === 'packages/ui/src/timeline-bar.tsx' &&
      tag === 'td' &&
      name === 'onPointerLeave')
  )
}

function cardList(opening, bindings, file) {
  const { parent, binding, direct } = bindings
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
  if (list?.name.name !== container) return false
  const owner = component(list, parent, plan ? 'AgentPlan' : 'NodeOwners')
  if (!owner) return false
  return plan
    ? direct(
        unique(list, 'aria-label', bindings)?.value?.expression,
        propertyBinding(owner.params[0], 'label'),
      )
    : list.attributes.some(
        (a) => a.name?.name === 'data-node-owners' && a.value?.value === '',
      )
}

function activityElements(opening, bindings, file) {
  if (file !== 'packages/ui/src/activity-feed.tsx') return false
  const { parent, binding, direct } = bindings
  const tag = opening.name.name
  if (tag === 'article') {
    const owner = component(opening, parent, 'ActivityCommentRow', 'Program')
    return (
      !!owner &&
      opening.attributes.some(
        (a) =>
          a.name?.name === 'data-activity-comment' && a.value?.value === '',
      ) &&
      unique(opening, 'aria-labelledby', bindings)?.value?.expression !==
        undefined
    )
  }
  if (tag === 'ol') {
    const feed = component(opening, parent, 'ActivityFeed')
    if (feed)
      return direct(
        unique(opening, 'aria-label', bindings)?.value?.expression,
        propertyBinding(feed.params[0], 'label'),
      )
    const group = component(opening, parent, 'ActivityGroupRow', 'Program')
    return (
      !!group &&
      opening.attributes.some(
        (a) =>
          a.name?.name === 'data-activity-group-list' && a.value?.value === '',
      )
    )
  }
  if (tag === 'li') {
    const fn = enclosingFn(opening, parent)
    if (
      fn?.type === 'FunctionExpression' &&
      fn.id?.name === 'ActivityRow' &&
      parent(fn)?.type === 'CallExpression' &&
      binding(parent(fn).callee)?.from === 'react' &&
      binding(parent(fn).callee)?.name === 'memo'
    )
      return opening.attributes.some(
        (a) => a.name?.name === 'data-activity-item',
      )
    let list
    for (let n = parent(parent(opening)); n; n = parent(n)) {
      if (n.type !== 'JSXElement') continue
      const part = n.openingElement
      const ref = binding(part.name)
      if (ref?.from === 'react' && ref.name === 'Fragment') continue
      list = part
      break
    }
    return (
      list?.name.name === 'ol' &&
      !!component(list, parent, 'ActivityGroupRow', 'Program') &&
      list.attributes.some(
        (a) =>
          a.name?.name === 'data-activity-group-list' && a.value?.value === '',
      )
    )
  }
  return false
}

function panelFocus(opening, attr, { parent, binding, direct }, file) {
  const name = attr.name.name
  if (name !== 'onFocusCapture' && name !== 'onBlurCapture') return false
  const feed = file === 'packages/ui/src/activity-feed.tsx'
  const owner = component(
    opening,
    parent,
    feed ? 'ActivityFeed' : 'AgentRunPanel',
  )
  const marker = feed ? 'data-activity-feed' : 'data-agent-run'
  if (
    !owner ||
    !opening.attributes.some(
      (a) => a.name?.name === marker && a.value?.value === '',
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
          direct(attr.value?.expression, propertyBinding(id, handler))
        )
      }),
  )
}

function localHandler(owner, attr, name, direct) {
  const fn = owner?.body.body.find(
    (n) => n.type === 'FunctionDeclaration' && n.id.name === name,
  )
  return direct(attr.value?.expression, fn?.id.start)
}

function scopeInput(opening, attr, { parent, direct }) {
  const event = attr.name.name
  if (event !== 'onPointerDownCapture' && event !== 'onKeyDownCapture')
    return false
  let statement = parent(parent(opening))
  while (statement?.type === 'ParenthesizedExpression')
    statement = parent(statement)
  const owner = component(opening, parent, 'Scope')
  return (
    statement?.type === 'ReturnStatement' &&
    parent(parent(statement)) === owner &&
    localHandler(
      owner,
      attr,
      event === 'onPointerDownCapture' ? 'pointerDown' : 'keyDown',
      direct,
    )
  )
}

function headerTabFocus(opening, attr, { parent, direct }) {
  if (
    attr.name.name !== 'onFocus' ||
    !opening.attributes.some(
      (a) => a.name?.name === 'data-header-tabs' && a.value?.value === '',
    )
  )
    return false
  const owner = enclosingFn(opening, parent)
  return (
    owner?.type === 'FunctionDeclaration' &&
    owner.id?.name === 'PageHeader' &&
    localHandler(owner, attr, 'revealTab', direct)
  )
}

function boardAttribute(opening, attr, { parent, direct }) {
  const event = attr.name.name
  if (event !== 'onContextMenu' && event !== 'onPointerLeave') return false
  const frame = component(opening, parent, 'BoardFrame')
  const owner =
    frame ?? (event === 'onContextMenu' && component(opening, parent, 'Card'))
  return (
    !!owner &&
    opening.attributes.some(
      (a) => a.name?.name === (frame ? 'data-aster-scroll' : 'data-board-card'),
    ) &&
    localHandler(
      owner,
      attr,
      event === 'onContextMenu' ? 'context' : 'track',
      direct,
    )
  )
}

const listProps = new Set(['role', 'tabIndex', 'onFocus', 'onBlur'])
function listAttribute(opening, attr, part, bindings) {
  const name = attr.name.name
  const member = (node, key) =>
    part?.type === 'Identifier' &&
    node?.type === 'MemberExpression' &&
    !node.computed &&
    node.property.name === key &&
    bindings.direct(node.object, part.start)
  if (
    unique(opening, name, bindings) !== attr ||
    !member(unique(opening, 'role', bindings)?.value?.expression, 'role')
  )
    return false
  if (
    name !== 'role' &&
    !opening.attributes.some((a) => a.name?.name === 'data-board-list')
  )
    return false
  const value = attr.value?.expression
  if (name !== 'tabIndex') return member(value, name)
  return (
    value?.type === 'ConditionalExpression' &&
    member(value.test, 'active') &&
    value.consequent.value === 0 &&
    value.alternate.type === 'UnaryExpression' &&
    value.alternate.operator === '-' &&
    value.alternate.argument.value === 1
  )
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

function scopedObserver(file, program, { global, direct }) {
  const messages = file === 'packages/ui/src/agent-log-size.ts'
  const panel = file === 'packages/ui/src/panel-focus.ts'
  if (!panel && !messages && file !== 'packages/ui/src/bulk-width.ts') return
  const wrapper = panel
    ? program.body.find(
        (n) => n.type === 'FunctionDeclaration' && n.id.name === 'watchPanel',
      )
    : program.body.find(
        (n) =>
          n.type === 'ExportNamedDeclaration' &&
          n.declaration?.type === 'FunctionDeclaration' &&
          n.declaration.id?.name ===
            (messages ? 'watchMessages' : 'watchWidth'),
      )?.declaration
  if (!wrapper) return
  const statements = wrapper.body.body
  const measure = statements[messages || panel ? 1 : 0]
  const setup = statements[2]
  const ctor = setup?.declarations?.[0]?.init
  if (
    measure?.type === 'FunctionDeclaration' &&
    measure.id &&
    setup?.kind === 'const' &&
    ctor?.type === 'NewExpression' &&
    ctor.callee.type === 'Identifier' &&
    global(ctor.callee) === (panel ? 'MutationObserver' : 'ResizeObserver') &&
    ctor.arguments.length === 1 &&
    direct(ctor.arguments[0], measure.id.start)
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
function schedulerGlobals(file, program, { global, direct }) {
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
  const fn = program.body
    .map((node) =>
      node.type === 'ExportNamedDeclaration' ? node.declaration : node,
    )
    .find(
      (node) =>
        node?.type === 'FunctionDeclaration' &&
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
    binding.declarations.length !== 1
  )
    return
  const [{ id, init }] = binding.declarations
  const cancel = cleanupExpression(result)
  if (
    id.type !== 'Identifier' ||
    init?.type !== 'CallExpression' ||
    init.optional ||
    cancel?.type !== 'CallExpression' ||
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
    !direct(init.arguments[0], fn.params[0].start) ||
    cancel.arguments.length !== 1 ||
    !direct(cancel.arguments[0], id.start)
  )
    return
  return new Set([init.callee, cancel.callee])
}

function cleanupExpression(statement) {
  if (statement?.type !== 'ReturnStatement') return
  const fn = statement.argument
  if (
    fn?.type === 'ArrowFunctionExpression' &&
    !fn.params.length &&
    fn.body.type === 'BlockStatement' &&
    fn.body.body.length === 1 &&
    fn.body.body[0].type === 'ExpressionStatement'
  )
    return fn.body.body[0].expression
}

function boardExit(file, program, { global, direct }) {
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
  if (first.type !== 'ExpressionStatement') return
  const calls = [first.expression, cleanupExpression(last)]
  for (const [index, call] of calls.entries()) {
    if (
      call?.type !== 'CallExpression' ||
      call.optional ||
      call.callee.type !== 'Identifier' ||
      global(call.callee) !==
        (index ? 'removeEventListener' : 'addEventListener') ||
      call.arguments.length !== 2 ||
      call.arguments[0].value !== 'blur' ||
      !direct(call.arguments[1], fn.params[0].start)
    )
      return
  }
  return new Set(calls.map((call) => call.callee))
}

function adapterParts(fn, parent, restricted) {
  const parts = {
    fns: new Map(),
    addEventListener: [],
    removeEventListener: [],
    scrollLeft: [],
    matchMedia: [],
    matches: [],
  }
  let invalid = false
  visit(fn.body, (node) => {
    if (
      node.type === 'FunctionDeclaration' &&
      node.id &&
      enclosingFn(node, parent) === fn
    )
      parts.fns.set(node.id.start, node)
    if (
      node.type === 'Property' &&
      parent(node)?.type === 'ObjectPattern' &&
      restricted.has(key(node))
    )
      invalid = true
    if (node.type !== 'MemberExpression') return
    const prop = key(node)
    if (node.computed && prop === undefined) invalid = true
    if (!restricted.has(prop)) return
    if (node.computed || node.optional || !parts[prop]) invalid = true
    else parts[prop].push(node)
  })
  if (!invalid) return parts
}

function collectPanBridge(file, program, { declaration, direct, parent }) {
  const approved = new Set()
  if (file !== PAN_BRIDGE) return approved
  const directParam = (id, ownerFn) =>
    ownerFn.params.find((p) => p.type === 'Identifier' && direct(id, p.start))
      ?.start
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
    const parts = adapterParts(fn, parent, PAN_MEMBERS)
    if (!parts) return
    const {
      addEventListener: adds,
      removeEventListener: removes,
      scrollLeft: scrolls,
      fns,
    } = parts
    if (adds.length !== 1 || removes.length !== 1 || scrolls.length !== 1)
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
      enclosingFn(addCall, parent) !== fn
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
    const removeCall = cleanupExpression(fn.body.body?.at(-1))
    if (
      removeCall?.type !== 'CallExpression' ||
      removeCall.callee !== removeMember ||
      removeCall.optional ||
      removeCall.arguments.length !== 2 ||
      !direct(removeMember.object, surfaceDecl)
    )
      return
    const [removeEvent, removeHandler] = removeCall.arguments
    if (
      removeEvent.type !== 'Literal' ||
      removeEvent.value !== 'wheel' ||
      !direct(removeHandler, handlerDeclPos)
    )
      return
    if (
      parent(scrollMember)?.type === 'ChainExpression' ||
      enclosingFn(scrollMember, parent) !== handlerFn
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

function collectReducedMotion(
  file,
  program,
  { direct, declaration, global, parent },
) {
  const windows = new Set()
  const members = new Set()
  if (file !== MOTION_FILE) return { windows, members }
  const isWithin = (node, ancestor) => {
    for (let cur = node; cur; cur = parent(cur))
      if (cur === ancestor) return true
    return false
  }
  const isMutated = (declPos, root) => {
    let mutated = false
    visit(root, (n) => {
      if (mutated || !direct(n, declPos)) return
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
      enclosingFn(list, parent) !== fn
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
    const parts = adapterParts(fn, parent, MOTION_DENIED)
    if (!parts) return
    const {
      addEventListener: adds,
      removeEventListener: removes,
      matchMedia: matchAccesses,
      matches: matchesAccesses,
      fns,
    } = parts
    if (matchAccesses.length !== 1) return
    const [matchMember] = matchAccesses
    const matchCall = parent(matchMember)
    if (
      !isReducedMotionCall(matchCall, matchMember) ||
      enclosingFn(matchCall, parent) !== fn
    )
      return

    const reader = !adds.length && !removes.length
    const [matchesMember] = matchesAccesses
    const queryPos = constQueryDecl(matchCall, fn)
    if (matchesAccesses.length > 1) return
    if (matchesMember) {
      const mp = parent(matchesMember)
      if (
        mp?.type === 'ChainExpression' ||
        (mp?.type === 'AssignmentExpression' && mp.left === matchesMember) ||
        (mp?.type === 'UpdateExpression' && mp.argument === matchesMember) ||
        (!(reader && matchesMember.object === matchCall) &&
          !direct(matchesMember.object, queryPos))
      )
        return
    }
    if (reader) {
      if (!matchesMember || enclosingFn(matchesMember, parent) !== fn) return
      readers.push({
        win: matchMember.object,
        nodes: [matchMember, matchesMember],
      })
      return
    }
    if (adds.length !== 1 || removes.length !== 1 || queryPos === undefined)
      return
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
      enclosingFn(addCall, parent) !== fn ||
      !direct(addMember.object, queryPos)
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
      !direct(removeMember.object, queryPos)
    )
      return
    const [removeEvent, removeHandler] = removeCall.arguments
    if (
      !isStringLiteral(removeEvent, 'change') ||
      !direct(removeHandler, handler.pos)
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

// The component of a file that draws lines worked out by the code next to it.
const pathComponents = new Map([
  ['packages/ui/src/timeline-links.tsx', 'DependencyPath'],
  ['packages/ui/src/node-flow-parts.tsx', 'DependencyPath'],
  ['packages/ui/src/chart-frame.tsx', 'ChartPath'],
])
export function isDrawnPath(file, value, { direct, parent }) {
  const name = pathComponents.get(file)
  const owner = name && component(value, parent, name, 'Program')
  return (
    !!owner &&
    value?.type === 'MemberExpression' &&
    !value.computed &&
    value.property.name === 'd' &&
    direct(value.object, propertyBinding(owner.params[0], 'line'))
  )
}

function linkAttribute(file, tag, attr, bindings, markerUrl) {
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
  if (name === 'd') return isDrawnPath(file, value, bindings)
  if (name === 'strokeDasharray')
    return (
      value?.type === 'ConditionalExpression' &&
      value.consequent.value === '4 3' &&
      bindings.global(value.alternate) === 'undefined'
    )
  return (
    (name === 'markerStart' || name === 'markerEnd') &&
    value?.type === 'CallExpression' &&
    bindings.direct(value.callee, markerUrl)
  )
}

export function capabilities(source, owner, receivers) {
  const brand = brandAttributes(source)
  const ui = owner === 'ui' && source.file.startsWith('packages/ui/src/')
  function permits(tag, name, value) {
    if (tag === undefined) return name !== 'as' && name !== 'asChild'
    if (name === 'lang' && owner === 'storybook') return true
    if (ui && (name === 'translate' || uiHandlers.has(name))) return true
    if (tag === 'div' && name === 'inert')
      return source.file === 'packages/ui/src/composer-parts.tsx' && !value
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
  const observer = scopedObserver(file, program, bindings)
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
      file !== 'packages/platform/src/browser.ts' &&
      file !== 'packages/platform/src/save-file.ts'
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
      const external =
        (tag === 'a' && n.name.name === 'a' && textLink(file, n, bindings)) ||
        viewedFile(file, n, bindings)
      if (tag !== undefined) {
        const grant = tags.get(tag)
        const list =
          ui &&
          tag === n.name.name &&
          ((file === 'packages/ui/src/timeline-card.tsx' &&
            (tag === 'ul' || tag === 'li')) ||
            (file === 'packages/ui/src/timeline-schedule-strip.tsx' &&
              (tag === 'ul' || tag === 'del' || tag === 'ins')))
        if (
          !navigation &&
          !external &&
          !(tag === n.name.name && formTags.get(file)?.includes(tag)) &&
          !(ui && tag === n.name.name && cardList(n, bindings, file)) &&
          !(ui && tag === n.name.name && activityElements(n, bindings, file)) &&
          !list &&
          grant !== '*' &&
          !(ui && grant === owner) &&
          !(links && tag === n.name.name && linkTags.has(tag))
        )
          return deny(n)
      }
      const board =
        ui &&
        [
          'packages/ui/src/board-frame.tsx',
          'packages/ui/src/board-card.tsx',
          'packages/ui/src/board-window.tsx',
        ].includes(file) &&
        tag === 'div' &&
        n.name.name === tag
      const listPart = board && component(n, bindings.parent, 'WindowPart')
      if (external) return
      for (const attr of n.attributes) {
        if (listPart && listProps.has(attr.name?.name)) {
          if (!listAttribute(n, attr, listPart.params[0], bindings))
            return deny(n)
          continue
        }
        if (brand.has(attr)) continue
        if (navigation && ['href', 'onClick'].includes(attr.name.name)) continue
        if (listStart(file, n, attr, bindings)) continue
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
          linkAttribute(file, tag, attr, bindings, markerUrl)
        )
          continue
        if (
          ui &&
          tag === n.name.name &&
          attr.type === 'JSXAttribute' &&
          ((((file === 'packages/ui/src/agent-run-panel.tsx' &&
            tag === 'section') ||
            (file === 'packages/ui/src/activity-feed.tsx' && tag === 'div')) &&
            panelFocus(n, attr, bindings, file)) ||
            (file === 'packages/ui/src/scope.tsx' &&
              tag === 'div' &&
              scopeInput(n, attr, bindings)) ||
            (board && boardAttribute(n, attr, bindings)) ||
            (file === 'packages/ui/src/page-header.tsx' &&
              tag === 'div' &&
              headerTabFocus(n, attr, bindings)) ||
            (tag === 'path' &&
              attr.name.name === 'd' &&
              isDrawnPath(file, attr.value?.expression, bindings)) ||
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
          ![...entries].every(
            ([name, value]) =>
              !(listPart && listProps.has(name)) && permits(tag, name, value),
          )
        )
          return deny(n)
      }
    }
  })
}
