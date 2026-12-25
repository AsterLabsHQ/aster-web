import babel from '@rolldown/plugin-babel'
import { reactCompilerPreset } from '@vitejs/plugin-react'
import type { PluginOption } from 'vite'

export function reactCompiler(): PluginOption {
  return babel({
    presets: [reactCompilerPreset({ panicThreshold: 'all_errors' })],
  })
}
