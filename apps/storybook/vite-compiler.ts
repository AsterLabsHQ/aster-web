import babel from '@rolldown/plugin-babel'
import { reactCompilerPreset } from '@vitejs/plugin-react'
import type { Plugin, PluginOption } from 'vite'

export function compiler(): PluginOption[] {
  return [babel({ presets: [reactCompilerPreset()] }), compilerEvidence()]
}

function compilerEvidence(): Plugin {
  const targets = [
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
  const verified = new Set<string>()
  return {
    name: 'aster:verify-react-compiler',
    enforce: 'post',
    transform(code, id) {
      const path = id.replaceAll('\\', '/').replace(/\?.*$/, '')
      const target = targets.find((name) => path.endsWith('/' + name))
      if (target === undefined) return
      if (
        !this.parse(code).body.some(
          (statement) =>
            statement.type === 'ImportDeclaration' &&
            statement.source.value === 'react/compiler-runtime' &&
            statement.specifiers.length > 0,
        )
      )
        this.error('React Compiler did not transform ' + id)
      verified.add(target)
    },
    generateBundle() {
      for (const target of targets)
        if (!verified.has(target))
          this.error('Missing compiled module ' + target)
    },
  }
}
