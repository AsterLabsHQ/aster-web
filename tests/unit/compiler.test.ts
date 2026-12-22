import { expect, it, vi } from 'vitest'
import { build, type PluginOption } from 'vite'

const modules = [
  'packages/ui/src/controls.tsx',
  'apps/storybook/src/grid.stories.tsx',
  'packages/grid/src/grid.tsx',
  'packages/grid/src/window.ts',
  'apps/storybook/src/timeline.stories.tsx',
  'packages/timeline/src/timeline.tsx',
  'apps/storybook/src/board.stories.tsx',
  'packages/board/src/board.tsx',
  'packages/ui/src/board-parts.tsx',
  'apps/storybook/src/view-toolbar.stories.tsx',
  'packages/view-query/src/view-toolbar.tsx',
  'packages/view-query/src/panel.tsx',
  'packages/ui/src/filter-toolbar.tsx',
  'packages/ui/src/timeline-parts.tsx',
  'packages/ui/src/timeline-links.tsx',
  'packages/markdown/src/markdown-text.tsx',
]

async function compile(missing?: string) {
  const { compiler } = await vi.importActual<{
    compiler: () => PluginOption[]
  }>('../../apps/storybook/vite-compiler')
  return build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      rolldownOptions: {
        input: modules.filter((id) => id !== missing),
        external: ['react/compiler-runtime'],
      },
    },
    plugins: [
      {
        name: 'compiled-fixture',
        enforce: 'pre',
        resolveId(id) {
          if (modules.includes(id)) return '\0fixture/' + id
        },
        load(id) {
          if (id.startsWith('\0fixture/'))
            return 'import {c} from "react/compiler-runtime";export {c}'
        },
      },
      ...compiler(),
    ],
  })
}

it('accepts all compiled modules', async () => {
  await expect(compile()).resolves.toBeDefined()
})

it.each(modules)(
  'rejects a compiled story missing the %s transform',
  async (missing) => {
    await expect(compile(missing)).rejects.toThrow(
      'Missing compiled module ' + missing,
    )
  },
)
