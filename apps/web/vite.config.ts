import { relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { reactCompiler } from '../../tooling/vite-compiler'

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
    reactCompiler(),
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
  build: {
    manifest: true,
    rolldownOptions: {
      output: {
        // Without these groups the bundler guesses which parts to join. An import in one
        // page then splits the first load into dozens of files.
        codeSplitting: {
          groups: [
            { name: 'start', tags: ['$initial'], priority: 2 },
            // The frame of all pages, with everything that it needs.
            {
              name: 'frame',
              test: /[\\/]apps[\\/]web[\\/]src[\\/]frame\.tsx$/,
              priority: 1,
            },
          ],
        },
      },
    },
  },
  worker: { plugins: () => [ownership(true)] },
})
