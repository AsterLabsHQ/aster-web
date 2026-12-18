import { parsers as html } from 'prettier/plugins/html'
import { readdirSync, statSync } from 'node:fs'
import { projects } from '../projects.mjs'
import { parseSync } from 'oxc-parser'

import { read, json } from '../run.mjs'
export { read, json }
export { visit } from '../conflicts/scope.mjs'
export function files(directory, pattern, excluded = new Set()) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = directory + '/' + entry.name
    if (excluded.has(path)) return []
    if (entry.isSymbolicLink()) throw Error('Unexpected source link ' + path)
    if (entry.isDirectory()) return files(path, pattern, excluded)
    return pattern.test(path) ? [path] : []
  })
}

const script = /\.[cm]?[jt]sx?$/
export const production = projects.filter((p) =>
  /^(apps|domains|packages)\//.test(p),
)

export async function entryTags(text, baseError, checkAttribute) {
  const document = await html.html.parse(text, { parser: 'html' })
  const tags = []
  function inspect(node) {
    if (checkAttribute) node.attrs?.forEach(checkAttribute)
    const name = node.name?.toLowerCase()
    if (['base', 'script', 'style', 'link'].includes(name)) {
      const { line, col } = node.sourceSpan.start
      const at = line + 1 + ':' + (col + 1)
      if (name === 'base') throw Error(baseError(at))
      const attrs = Object.fromEntries(
        node.attrs.map((a) => [a.name.toLowerCase(), a.value]),
      )
      tags.push({ name, node, at, attrs })
    }
    node.children?.forEach(inspect)
  }
  inspect(document)
  return tags
}
export async function webEntry(text = read('apps/web/index.html')) {
  const tags = await entryTags(text, () => 'ARCH-ENTRY apps/web/index.html')
  const scripts = tags.filter((t) => t.name === 'script').map((t) => t.attrs)
  if (
    scripts.length !== 1 ||
    scripts[0].type !== 'module' ||
    scripts[0].src !== '/src/main.tsx'
  )
    throw Error('ARCH-ENTRY apps/web/index.html')
}

export function sources() {
  const paths = []
  for (const base of production) {
    const inputs = files(base + '/src', script)
    if (!inputs.length) throw Error('Empty source root ' + base)
    const entries = Object.values(json(base + '/package.json').exports ?? {})
    if (base === 'apps/web') entries.push('./src/main.tsx')
    if (base === 'apps/storybook') {
      entries.push('./.storybook/preview.ts')
      inputs.push(base + '/.storybook/preview.ts')
    }
    if (!entries.length) throw Error('Missing workspace exports ' + base)
    for (const entry of entries) {
      const file = base + '/' + entry.slice(2)
      if (
        !entry.startsWith('./') ||
        entry.split('/').includes('..') ||
        !statSync(file).isFile() ||
        !(inputs.includes(file) || file.endsWith('.css'))
      )
        throw Error('Unresolved workspace entry ' + file)
    }
    paths.push(...inputs)
  }
  if (!paths.length) throw Error('No workspace inputs')
  return paths
}

export function tools() {
  const installs = new Set(
    projects
      .filter((p) => p.startsWith('tooling/'))
      .map((p) => p + '/node_modules'),
  )
  const paths = files('tooling', script, installs)
  if (!paths.length) throw Error('No tooling inputs')
  return paths
}

export function parse(file, text = read(file)) {
  const { program, errors, comments } = parseSync(file, text, {
    sourceType: 'module',
  })
  if (errors.length) throw Error(file + ' ' + JSON.stringify(errors))
  const diagnostics = []
  function report(node, id, detail) {
    const lines = text.slice(0, node.start).split('\n')
    diagnostics.push({
      file,
      id,
      line: lines.length,
      column: lines.at(-1).length + 1,
      detail,
    })
  }
  return { file, text, program, comments, diagnostics, report }
}

export function verify(diagnostics, summary) {
  if (diagnostics.length) {
    for (const { file, line, column, id, detail } of diagnostics)
      console.error(file + ':' + line + ':' + column, id, detail)
    throw Error('Policy failed with ' + diagnostics.length + ' diagnostics')
  }
  console.log(summary)
}
