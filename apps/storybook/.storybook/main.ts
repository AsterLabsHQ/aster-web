import type { StorybookConfig } from '@storybook/react-vite'
import tailwindcss from '@tailwindcss/vite'
import { compiler } from '../vite-compiler'
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  core: { disableTelemetry: true },
  stories: ['../src/**/*.stories.tsx'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-vitest'],
  typescript: { reactDocgen: false },
  previewHead(head) {
    // Keep links in the preview document and remove only Storybook's own default.
    const target = '<base target="_parent" />'
    if (head?.split(target).length !== 2) throw Error('CSS-PREVIEW-BASE')
    return head.replace(target, '')
  },
  viteFinal(config) {
    config.plugins ??= []
    config.plugins.push(...compiler(), tailwindcss())
    return config
  },
}
export default config
