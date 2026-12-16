import { headers } from '../deploy/headers.mjs'
import { preview } from 'vite'
import { production } from '../tooling/chunks.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
export default async function serve() {
  mkdirSync('artifacts', { recursive: true })
  writeFileSync('artifacts/shell.json', JSON.stringify(production()))
  const server = await preview({
    root: 'apps/web',
    configFile: false,
    preview: { headers, host: '127.0.0.1', port: 4173, strictPort: true },
  })
  return () => server.close()
}
