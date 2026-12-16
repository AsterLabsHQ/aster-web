import { cruise } from 'dependency-cruiser'
import { parse, visit } from './source.mjs'
import { edge } from './policy.mjs'

export async function graph(inputs) {
  const expected = new Set(inputs)
  if (!expected.size || expected.size !== inputs.length)
    throw Error('ARCH-COVERAGE inputs')
  const { output } = await cruise(inputs, {
    doNotFollow: { path: '^node_modules/' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'browser', 'default'],
    },
    tsPreCompilationDeps: true,
    outputType: 'json',
  })
  const { modules } = JSON.parse(output)
  const result = []
  const seen = new Set()
  for (const { source, dependencies, couldNotResolve } of modules) {
    const file = source.replaceAll('\\', '/')
    if (!expected.has(file)) {
      if (file.startsWith('node_modules/')) continue
      if (/^(apps|domains|packages)\/[^/]+\/src\/.+\.(json|css)$/.test(file))
        continue
      if (couldNotResolve) continue
      result.push({
        file,
        id: 'ARCH-COVERAGE',
        line: 1,
        column: 1,
        detail: 'Classify the resolved source in the workspace scan',
      })
      continue
    }
    seen.add(file)
    const { program, report, diagnostics } = parse(file)
    for (const dep of dependencies) {
      const target = dep.resolved.replaceAll('\\', '/')
      const withinWorkspace = /^(apps|domains|packages)\//.test(target)
      let site = program
      visit(program, (n) => {
        if (n.source?.value === dep.module) site = n
      })
      const id = edge(
        file,
        dep.module,
        dep.dynamic,
        dep.dependencyTypes.includes('type-only'),
      )
      if (dep.circular)
        report(site, 'ARCH-CYCLE', 'Break dependency cycle to ' + target)
      if (dep.couldNotResolve)
        report(site, 'ARCH-UNRESOLVED', 'Cannot resolve ' + dep.module)
      if (id) report(site, id, 'Unapproved dependency ' + dep.module)
      if (withinWorkspace) {
        const [area, owner] = target.split('/')
        if (
          !file.startsWith(area + '/' + owner + '/') &&
          ![
            '@aster/' + owner,
            '@aster/' + owner + '/' + dep.module.split('/')[2],
          ].includes(dep.module)
        )
          report(site, 'ARCH-ALIAS', 'Use the public package for ' + target)
      }
    }
    result.push(...diagnostics)
  }
  for (const file of inputs)
    if (!seen.has(file)) throw Error('dependency-cruiser missed ' + file)
  return result
}
