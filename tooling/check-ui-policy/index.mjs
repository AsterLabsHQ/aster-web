import { checkHost } from '../conflicts/host.mjs'
import { verifyExports } from './classes.mjs'
import {
  files as findFiles,
  production,
  sources,
  verify,
} from '../deps/source.mjs'
import { conflicts } from '../conflicts/check.mjs'
import { scan, scanCss } from './policy.mjs'

verifyExports()
const files = sources()
const results = files.map((file) => scan(file))
const styles = production.flatMap((base) => findFiles(base + '/src', /\.css$/))
if (!styles.includes('packages/ui/src/styles.css'))
  throw Error('Missing UI stylesheet')
await conflicts(results)
verify(
  [
    ...checkHost(files, new Map(), false),
    ...results.flatMap((r) => r.diagnostics),
    ...styles.flatMap((file) => scanCss(file)),
  ],
  'UI policy + Tailwind conflict checks: ' +
    results.length +
    ' modules, ' +
    styles.length +
    ' stylesheets',
)
