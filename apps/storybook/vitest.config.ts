import { defineConfig } from 'vitest/config'
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import { playwright } from '@vitest/browser-playwright'
import tailwindcss from '@tailwindcss/vite'
import { reactCompiler } from '../../tooling/vite-compiler'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('.', import.meta.url))
export default defineConfig({
  root,
  optimizeDeps: {
    include: [
      '@aster/ui > @base-ui/react/collapsible',
      '@aster/ui > @base-ui/react/fieldset',
      '@aster/ui > @base-ui/react/toast',
      '@aster/ui > @base-ui/react/alert-dialog',
      '@aster/ui > @base-ui/react/drawer',
    ],
  },
  plugins: [
    reactCompiler(),
    tailwindcss(),
    storybookTest({ configDir: root + '.storybook' }),
  ],
  test: {
    maxWorkers: 2,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
})
