import { preview } from 'vite'
import { production } from '../tooling/chunks.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const headers = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; connect-src 'self' https://files.test; img-src 'self' https://files.test; font-src 'self'; style-src 'self'; frame-src https://files.test; media-src 'none'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
}
export default async function serve() {
  mkdirSync('artifacts', { recursive: true })
  writeFileSync('artifacts/shell.json', JSON.stringify(production()))
  const server = await preview({
    root: 'apps/web',
    configFile: false,
    plugins: [
      {
        name: 'aster:no-content',
        configurePreviewServer({ middlewares }) {
          middlewares.use('/no-content', (_, response) => {
            response.writeHead(204).end()
          })
          // WebKit saves no file that a test answers itself.
          middlewares.use('/saved-file', (_, response) => {
            response
              .writeHead(200, {
                'Content-Type': 'text/csv',
                'Content-Disposition': 'attachment; filename="plan.csv"',
              })
              .end('a,b,c')
          })
        },
      },
    ],
    preview: { headers, host: '127.0.0.1', port: 4173, strictPort: true },
  })
  return () => server.close()
}
