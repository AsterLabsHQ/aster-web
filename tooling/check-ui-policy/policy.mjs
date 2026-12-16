import { writes } from '../deps/capabilities.mjs'
import { scope } from '../conflicts/scope.mjs'
import { parse, visit } from '../deps/source.mjs'
import { classes } from './classes.mjs'

export function scan(file, text) {
  const source = parse(file, text)
  const { program, report } = source
  const bindings = scope(source)
  const { global } = bindings
  const { allowedObject, dynamic } = writes(file, bindings)
  visit(program, (n) => {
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
      n.type === 'ImportSpecifier' &&
      ['createElement', 'cloneElement'].includes(n.imported.name) &&
      !file.startsWith('packages/i18n/')
    )
      report(n, 'UI-STYLE', 'Use checked JSX props')
    if (
      n.type === 'ImportDeclaration' &&
      /\.css$/.test(n.source.value) &&
      !(n.source.value === '@aster/ui/styles.css' && file.startsWith('apps/'))
    )
      report(n, 'UI-STYLE', 'Use the shared stylesheet')
  })
  return { ...source, ...classes(source, bindings) }
}
