import { relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'

const modulePath = (id: string) =>
  relative(process.cwd(), id).replaceAll('\\', '/')

function ownership(worker = false): Plugin {
  return {
    name: 'aster:module-owners',
    apply: 'build',
    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).filter(
        (chunk) => chunk.type === 'chunk',
      )
      const entry = chunks[0]
      if (!entry) throw Error('No rendered chunks')
      const owners = Object.fromEntries(
        chunks.map((chunk) => [
          chunk.fileName,
          chunk.moduleIds.map(modulePath),
        ]),
      )
      if (!worker) {
        const graph = Object.fromEntries(
          chunks.map((chunk) => [
            chunk.fileName,
            {
              modules: Object.keys(chunk.modules).map(modulePath),
              imports: chunk.imports,
              dynamicImports: chunk.dynamicImports,
            },
          ]),
        )
        this.emitFile({
          type: 'asset',
          fileName: '.vite/modules.json',
          source: JSON.stringify(graph),
        })
      }
      this.emitFile({
        type: 'asset',
        fileName: worker
          ? '.vite/worker-' + entry.name + '.json'
          : '.vite/owners.json',
        source: JSON.stringify(owners),
      })
    },
  }
}
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    ownership(),
    {
      name: 'aster:local-config',
      configureServer(server) {
        server.middlewares.use('/runtime-config.json', (_, res) => {
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ deployment: 'private', locale: 'en' }))
        })
      },
    },
  ],
  // The local gateway finds the organization by its own host name.
  server: {
    proxy: {
      '/open': { target: 'http://localhost:18080', changeOrigin: true },
    },
  },
  build: { manifest: true },
  worker: { plugins: () => [ownership(true)] },
})
