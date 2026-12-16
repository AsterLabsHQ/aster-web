import { brandAttributes } from '../deps/capabilities.mjs'
import { checkPairs } from '../pairs.mjs'
import { scope, unwrap, fields } from '../conflicts/scope.mjs'
import assert from 'node:assert/strict'
import { json, parse, sources, verify, visit } from '../deps/source.mjs'

function keys(en, zh) {
  const names = Object.keys(en)
  if (!names.length || names.length !== Object.keys(zh).length)
    throw Error('I18N-KEYS #')
  for (const name of names) {
    if (
      !name.trim() ||
      ![en[name], zh[name]].every((v) => typeof v === 'string' && v.trim())
    )
      throw Error('I18N-KEYS #/' + name)
  }
  return names.length
}
const metadata = new Set(
  'className type role aria-hidden id name htmlFor autoComplete testId variant theme density messageKey'.split(
    ' ',
  ),
)
function literals(file, text) {
  const source = parse(file, text)
  const { program, report, diagnostics } = source
  const { spread, constant, imported } = scope(source)
  const translations = new Map([['@aster/i18n', ['useMessages']]])
  if (file.startsWith('apps/web/src/'))
    translations.set('./title', ['usePageTitle'])
  const brand = brandAttributes(source)
  const seen = new Set()
  const reject = (n) =>
    report(n, 'I18N-LITERAL', 'Use a translated message or static metadata')
  const children = {
    ConditionalExpression: (n) => [n.consequent, n.alternate],
    BinaryExpression: (n) => [n.left, n.right],
    LogicalExpression: (n) =>
      n.operator === '&&' ? [n.right] : [n.left, n.right],
    SpreadElement: (n) => [n.argument],
    ArrayExpression: (n) => n.elements,
    SequenceExpression: (n) => [n.expressions.at(-1)],
    Identifier: (n) => [constant(n)],
    MemberExpression: (n) => [n.object],
    ArrowFunctionExpression: (n) => [n.body],
    CallExpression(n) {
      if (imported(n.callee, translations) === 'usePageTitle') return []
      const init = n.callee.type === 'Identifier' && constant(n.callee)
      if (
        init?.type === 'CallExpression' &&
        imported(init.callee, translations) === 'useMessages'
      )
        return []
      return [n.callee, ...n.arguments]
    },
  }
  function inspect(node) {
    const n = unwrap(node)
    if (!n || seen.has(n)) return
    seen.add(n)
    if (children[n.type]) return children[n.type](n).forEach(inspect)
    if (n.type === 'Literal' || n.type === 'JSXText') {
      if (typeof n.value === 'string' && n.value.trim()) reject(n)
    } else if (n.type === 'TemplateLiteral') {
      if (n.quasis.some((q) => q.value.cooked.trim())) reject(n)
      n.expressions.forEach(inspect)
    } else if (
      !/^(?:JSXElement|JSXFragment|JSXEmptyExpression|ThisExpression|UnaryExpression)$/.test(
        n.type,
      )
    )
      reject(n)
  }
  function attribute(name, n) {
    if (!metadata.has(name) && !/^data-/.test(name)) inspect(n)
  }
  visit(program, (n, parent) => {
    if (n.type === 'JSXText') inspect(n)
    if (n.type === 'JSXSpreadAttribute') {
      const props = fields(spread(n.argument))
      if (!props) return reject(n)
      for (const [name, value] of props) attribute(name, value)
    }
    if (n.type === 'JSXAttribute' && !brand.has(n))
      attribute(n.name.name, n.value?.expression ?? n.value)
    if (n.type === 'JSXExpressionContainer' && parent.type !== 'JSXAttribute')
      inspect(n.expression)
  })
  return diagnostics
}

for (const [en, zh, message] of [
  [{ x: 'a' }, { y: 'b' }, 'I18N-KEYS #/x'],
  [{}, {}, 'I18N-KEYS #'],
  [{ x: ' ' }, { x: 'b' }, 'I18N-KEYS #/x'],
  [{ '': 'a' }, { '': 'b' }, 'I18N-KEYS #/'],
  [{ ' ': 'a' }, { ' ': 'b' }, 'I18N-KEYS #/ '],
]) {
  assert.equal(keys({ x: 'a' }, { x: 'b' }), 1)
  assert.throws(() => keys(en, zh), { message })
}
checkPairs('messages', 19, literals)
function inputSet(paths) {
  const inputs = paths.filter((f) => !f.startsWith('apps/storybook/'))
  if (!inputs.length) throw Error('I18N-EMPTY workspace')
  return inputs
}
assert.deepEqual(inputSet(['apps/web/src/main.tsx']), ['apps/web/src/main.tsx'])
assert.throws(() => inputSet(['apps/storybook/src/a.tsx']), {
  message: 'I18N-EMPTY workspace',
})
const base = 'packages/i18n/src/'
const count = keys(json(base + 'en.json'), json(base + 'zh-CN.json'))
const inputs = inputSet(sources())
verify(
  inputs.flatMap((f) => literals(f)),
  'English and Chinese: ' + count + ' keys, ' + inputs.length + ' modules',
)
