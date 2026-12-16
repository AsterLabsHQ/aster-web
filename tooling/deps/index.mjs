import { checkHost } from '../conflicts/host.mjs'
import {
  webEntry,
  tools,
  production,
  json,
  sources,
  verify,
} from './source.mjs'
import { scan, aliases } from './policy.mjs'
import { graph } from './graph.mjs'

await webEntry()
const inputs = sources()
const tooling = tools()
const violations = [
  ...checkHost(inputs),
  ...tooling.flatMap((file) => scan(file)),
]
for (const file of [
  'apps/web/vite.config.ts',
  'apps/storybook/.storybook/main.ts',
])
  violations.push(...aliases(file))
for (const file of [
  'tsconfig.base.json',
  ...production.map((base) => base + '/tsconfig.json'),
]) {
  if (json(file).compilerOptions?.paths)
    violations.push({
      file,
      id: 'ARCH-ALIAS',
      line: 1,
      column: 1,
      detail: 'Use workspace package exports',
    })
}
violations.push(...(await graph(inputs)))
verify(
  violations,
  'Oxc + dependency-cruiser: ' +
    inputs.length +
    ' source modules, ' +
    tooling.length +
    ' tooling files',
)
