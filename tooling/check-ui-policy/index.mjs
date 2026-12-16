import { checkHost } from '../conflicts/host.mjs'
import { verifyExports } from './classes.mjs'
import { sources, verify } from '../deps/source.mjs'
import { conflicts } from '../conflicts/check.mjs'
import { scan } from './policy.mjs'

verifyExports()
const files = sources()
const results = files.map((file) => scan(file))
await conflicts(results)
verify(
  [
    ...checkHost(files, new Map(), false),
    ...results.flatMap((r) => r.diagnostics),
  ],
  'UI policy + Tailwind conflict checks: ' + results.length + ' modules',
)
