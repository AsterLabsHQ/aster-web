import { expect, it, vi } from 'vitest'
import { build, type PluginOption } from 'vite'

const modules = [
  'packages/ui/src/controls.tsx',
  'apps/storybook/src/grid.stories.tsx',
  'packages/grid/src/grid.tsx',
  'packages/grid/src/window.ts',
  'apps/storybook/src/timeline.stories.tsx',
  'packages/timeline/src/timeline.tsx',
  'packages/timeline/src/bottom-strip.tsx',
  'packages/timeline/src/cursor.ts',
  'packages/timeline/src/day-view.ts',
  'packages/timeline/src/days.ts',
  'packages/timeline/src/dependency-layer.tsx',
  'packages/timeline/src/embedded-table.tsx',
  'packages/timeline/src/measures.ts',
  'packages/timeline/src/schedule-editing.tsx',
  'packages/timeline/src/use-chart.ts',
  'apps/storybook/src/board.stories.tsx',
  'packages/board/src/board.tsx',
  'packages/ui/src/board-parts.tsx',
  'apps/storybook/src/view-toolbar.stories.tsx',
  'packages/view-query/src/view-toolbar.tsx',
  'packages/view-query/src/panel.tsx',
  'packages/ui/src/filter-toolbar.tsx',
  'packages/ui/src/timeline-axis.tsx',
  'packages/ui/src/timeline-bar.tsx',
  'packages/ui/src/timeline-card.tsx',
  'packages/ui/src/timeline-empty.tsx',
  'packages/ui/src/timeline-frame.tsx',
  'packages/ui/src/timeline-lanes.tsx',
  'packages/ui/src/timeline-pane.tsx',
  'packages/ui/src/timeline-rows.tsx',
  'packages/ui/src/timeline-schedule-strip.tsx',
  'packages/ui/src/timeline-links.tsx',
  'packages/markdown/src/markdown-text.tsx',
  'packages/editor/src/composer.tsx',
  'packages/editor/src/composer-editor.tsx',
  'packages/ui/src/composer-parts.tsx',
  'packages/ui/src/text-edit.tsx',
  'domains/identity/src/sign-in-page.tsx',
  'domains/identity/src/invitation-page.tsx',
  'packages/ui/src/entry-parts.tsx',
  'domains/work-items/src/page.tsx',
  'domains/work-items/src/part-loader.tsx',
  'domains/work-items/src/drawer.tsx',
  'domains/work-items/src/drawer-fields.tsx',
  'domains/work-items/src/comments.tsx',
  'domains/work-items/src/views/table-view.tsx',
  'domains/work-items/src/views/gantt-view.tsx',
  'domains/work-items/src/views/board-view.tsx',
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

// The feed renders again with each new comment and must not read all texts.
it('reads a Markdown text again only when it changes', async () => {
  const { compiler } = await vi.importActual<{
    compiler: () => PluginOption[]
  }>('../../apps/storybook/vite-compiler')
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: {
        entry: 'packages/markdown/src/markdown-text.tsx',
        formats: ['es'],
      },
      rolldownOptions: { external: (id) => !id.endsWith('markdown-text.tsx') },
    },
    plugins: compiler().slice(0, 1),
  })
  expect(JSON.stringify(result)).toMatch(
    /if \(\$\[\d+\] !== text\) \{[^}]*parse\(text\)/,
  )
})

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
