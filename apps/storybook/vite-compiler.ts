import babel from '@rolldown/plugin-babel'
import { reactCompilerPreset } from '@vitejs/plugin-react'
import type { PluginOption } from 'vite'

export function compiler(): PluginOption[] {
  let verified = false
  return [
    babel({ presets: [reactCompilerPreset()] }),
    {
      name: 'aster:verify-react-compiler',
      enforce: 'post',
      transform(code, id) {
        if (
          !/\/(packages\/ui\/src\/controls|apps\/storybook\/src\/grid\.stories)\.tsx(?:\?|$)/.test(
            id.replaceAll('\\', '/'),
          )
        )
          return
        if (!code.includes('react/compiler-runtime'))
          this.error('React Compiler did not transform ' + id)
        verified = true
      },
      generateBundle() {
        if (!verified) this.error('Missing compiled Storybook controls')
      },
    },
  ]
}
