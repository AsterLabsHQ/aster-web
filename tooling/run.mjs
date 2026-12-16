import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
export const read = (path) => readFileSync(path, 'utf8')
export const json = (path) => JSON.parse(read(path))
export function pnpm(args, { fail = false, cwd, env } = {}) {
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath, ...args],
    { encoding: 'utf8', cwd, env, maxBuffer: 16 * 1024 * 1024 },
  )
  if (result.error || result.status !== (fail ? Number(fail) : 0))
    throw (
      result.error ??
      Error(
        'Command failed: ' +
          args.join(' ') +
          '\n' +
          result.stdout +
          result.stderr,
      )
    )
  return result.stdout
}
