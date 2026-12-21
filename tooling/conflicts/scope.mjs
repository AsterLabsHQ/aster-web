import parser from '@typescript-eslint/parser'

export { parser }

export function visit(node, fn, parent) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) visit(item, fn, parent)
  } else if (node.type) {
    fn(node, parent)
    for (const child of Object.values(node)) visit(child, fn, node)
  }
}
const wrappers = new Set(
  'TSAsExpression TSSatisfiesExpression TSNonNullExpression TSTypeAssertion TSInstantiationExpression ParenthesizedExpression ChainExpression'.split(
    ' ',
  ),
)
export function unwrap(node) {
  while (wrappers.has(node?.type)) node = node.expression
  return node
}
export function key(n) {
  const part = unwrap(n.key ?? n.property)
  if (!part) return
  if (!n.computed) return part.name ?? part.value
  if (part.type === 'Literal') return part.value
  if (part.type === 'TemplateLiteral' && !part.expressions.length)
    return part.quasis[0].value.cooked
}
export function fields(n) {
  if (
    n?.type !== 'ObjectExpression' ||
    n.properties.some(
      (p) =>
        p.type !== 'Property' ||
        p.kind !== 'init' ||
        p.computed ||
        key(p) === '__proto__',
    )
  )
    return
  return new Map(n.properties.map((p) => [key(p), p.value]))
}

export function propertyBinding(pattern, name, defaultValue) {
  const prop = pattern?.properties?.find(
    (p) => p.type === 'Property' && !p.computed && p.key.name === name,
  )
  const id =
    defaultValue !== undefined &&
    prop?.value.type === 'AssignmentPattern' &&
    prop.value.right.value === defaultValue
      ? prop.value.left
      : prop?.value
  if (id?.type === 'Identifier') return id.start
}

export function scope({ file, text, program }) {
  const { scopeManager } = parser.parseForESLint(text, {
    filePath: file,
    sourceType: 'module',
    range: true,
  })
  // Match value references across both parsers by UTF-16 offset.
  const references = new Map()
  for (const block of scopeManager.scopes)
    for (const ref of block.references)
      if (ref.isValueReference) references.set(ref.identifier.range[0], ref)

  const parents = new Map(),
    constants = new Map(),
    spreads = new Set()
  visit(program, (n, parent) => {
    parents.set(n, parent)
    if (n.type === 'JSXSpreadAttribute') spreads.add(unwrap(n.argument).start)
    if (
      n.type === 'VariableDeclaration' &&
      n.kind === 'const' &&
      parent.type !== 'ExportNamedDeclaration'
    )
      for (const d of n.declarations)
        if (d.id.type === 'Identifier')
          constants.set(d.id.start, unwrap(d.init))
  })
  function reference(node) {
    if (node?.type === 'Identifier' || node?.type === 'JSXIdentifier')
      return references.get(node.start)
  }
  function global(node) {
    const ref = reference(node)
    if (!ref || parents.get(node)?.type === 'TSTypeQuery') return
    const runtime = ref.resolved?.defs.some(
      (d) =>
        !d.node.declare &&
        !d.parent?.declare &&
        d.node.type !== 'TSDeclareFunction' &&
        d.node.importKind !== 'type' &&
        d.parent?.importKind !== 'type',
    )
    return runtime ? undefined : ref.identifier.name
  }
  function declaration(node) {
    const binding = reference(node)?.resolved
    if (
      binding?.defs.length !== 1 ||
      binding.references.some((r) => r.isWrite() && !r.init)
    )
      return
    return binding.identifiers[0].range[0]
  }
  function binding(id) {
    if (declaration(id) === undefined) return
    const { node, parent } = references.get(id.start).resolved.defs[0]
    if (
      parent?.type !== 'ImportDeclaration' ||
      parent.importKind === 'type' ||
      node.importKind === 'type'
    )
      return
    return {
      from: parent.source.value,
      name:
        node.imported?.name ??
        (node.type === 'ImportNamespaceSpecifier' ? '*' : 'default'),
    }
  }
  // Resolve named and namespace imports at the reference site, including JSX.
  function imported(n, grants) {
    const ns = ['MemberExpression', 'JSXMemberExpression'].includes(n?.type)
    const ref = binding(ns ? n.object : n)
    if (!ref || (ns && ref.name !== '*')) return
    const name = ns ? key(n) : ref.name
    if (grants.get(ref.from)?.includes(name)) return name
  }
  const constant = (n) => constants.get(declaration(n))
  function local(n) {
    n = unwrap(n)
    return n?.type === 'Identifier' ? constant(n) : n
  }
  // A spread is a checked snapshot only when the binding has no other uses.
  function spread(n) {
    n = unwrap(n)
    if (n.type !== 'Identifier') return n
    const id = declaration(n)
    const binding = references.get(id)?.resolved
    if (
      binding?.references.every(
        (r) => r.init || spreads.has(r.identifier.range[0]),
      )
    )
      return constants.get(id)
  }
  return Object.freeze({
    global,
    declaration,
    direct: (node, position) =>
      position !== undefined &&
      node?.type === 'Identifier' &&
      declaration(node) === position,
    binding,
    imported,
    parent: (n) => parents.get(n),
    constant,
    local,
    spread,
  })
}
