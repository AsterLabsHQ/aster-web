import { resolve } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { build, type Plugin, type PluginOption, type UserConfig } from 'vite'

type CompilerModule = {
  reactCompiler: () => PluginOption
}

type ConfigModule = {
  default: UserConfig
}

type StorybookMainModule = {
  default: {
    viteFinal: (config: UserConfig) => UserConfig | Promise<UserConfig>
  }
}

const fixtureEntry = resolve('tests/unit/__compiler_fixture__.tsx')

const validComponent = `
export function Greeting({ name }: { name: string }) {
  return <div>{name}</div>
}
`

const refAccessComponent = `
import { useRef } from 'react'
export function BadRef() {
  const box = useRef(0)
  return <div>{box.current}</div>
}
`

const todoErrorComponent = `
export function BadYield({ items }: { items: readonly string[] }) {
  function* read() {
    for (const item of items) yield item
  }
  return <div>{[...read()].join(',')}</div>
}
`

async function loadCompiler() {
  const mod = await vi.importActual<CompilerModule>(
    '../../tooling/vite-compiler',
  )
  return mod.reactCompiler
}

function loadMocked<T>(specifier: string): Promise<T> {
  return import(specifier) as Promise<T>
}

async function flattenPlugins(option: PluginOption): Promise<Plugin[]> {
  const resolved = await option
  if (
    resolved === null ||
    resolved === undefined ||
    typeof resolved === 'boolean'
  )
    return []
  if (Array.isArray(resolved)) {
    const nested = await Promise.all(resolved.map(flattenPlugins))
    return nested.flat()
  }
  return [resolved]
}

async function babelPluginFrom(config: UserConfig): Promise<Plugin> {
  const plugins = await flattenPlugins(config.plugins)
  const found = plugins.find(
    (plugin) => plugin.name === '@rolldown/plugin-babel',
  )
  if (!found) throw Error('Missing @rolldown/plugin-babel plugin')
  return found
}

async function buildFixture(source: string, plugin: PluginOption) {
  return build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: {
        entry: fixtureEntry,
        formats: ['es'],
      },
      rolldownOptions: {
        external: (id) => id !== fixtureEntry,
      },
    },
    plugins: [
      {
        name: 'compiler-fixture',
        enforce: 'pre',
        resolveId(id) {
          if (id === fixtureEntry) return id
        },
        load(id) {
          if (id === fixtureEntry) return source
        },
      },
      plugin,
    ],
  })
}

afterEach(() => {
  vi.doUnmock('../../tooling/vite-compiler')
  vi.resetModules()
})

it('emits react/compiler-runtime import for a compilable component', async () => {
  const reactCompiler = await loadCompiler()
  const result = await buildFixture(validComponent, reactCompiler())
  const outputs = Array.isArray(result) ? result : [result]
  const chunks = outputs.flatMap((entry) =>
    'output' in entry
      ? entry.output.filter((item) => item.type === 'chunk')
      : [],
  )
  expect(chunks).toHaveLength(1)
  expect(chunks[0]?.imports).toContain('react/compiler-runtime')
  expect(chunks[0]?.code).toMatch(
    /import\s*\{[^}]+\}\s*from\s*["']react\/compiler-runtime["']/,
  )
})

it('fails the build when a component hits a React Compiler error', async () => {
  const reactCompiler = await loadCompiler()
  await expect(
    buildFixture(refAccessComponent, reactCompiler()),
  ).rejects.toThrow(/Cannot access refs during render/)
})

it('fails the build when a component hits a React Compiler Todo error', async () => {
  const reactCompiler = await loadCompiler()
  await expect(
    buildFixture(todoErrorComponent, reactCompiler()),
  ).rejects.toThrow(/Handle YieldExpression/)
})

// The feed renders again with each new comment and must not read all texts.
it('reads a Markdown text again only when it changes', async () => {
  const reactCompiler = await loadCompiler()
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
    plugins: [reactCompiler()],
  })
  expect(JSON.stringify(result)).toMatch(
    /if \(\$\[\d+\] !== text\) \{[^}]*parse\(text\)/,
  )
})

it('wires the shared strict compiler plugin into web and Storybook configs', async () => {
  const sentinel: Plugin = { name: 'aster:shared-compiler-sentinel' }
  const spy = vi.fn(() => sentinel)
  vi.resetModules()
  vi.doMock('../../tooling/vite-compiler', () => ({ reactCompiler: spy }))

  const webConfig = (
    await loadMocked<ConfigModule>('../../apps/web/vite.config')
  ).default
  const storybookMain = (
    await loadMocked<StorybookMainModule>(
      '../../apps/storybook/.storybook/main',
    )
  ).default
  const storybookVite = await storybookMain.viteFinal({ plugins: [] })
  const storybookVitest = (
    await loadMocked<ConfigModule>('../../apps/storybook/vitest.config')
  ).default

  expect(spy).toHaveBeenCalledTimes(3)
  expect(await flattenPlugins(webConfig.plugins)).toContain(sentinel)
  expect(await flattenPlugins(storybookVite.plugins)).toContain(sentinel)
  expect(await flattenPlugins(storybookVitest.plugins)).toContain(sentinel)
})

it('rejects skipped components through the real web and Storybook configs', async () => {
  const webConfig = (
    await vi.importActual<ConfigModule>('../../apps/web/vite.config')
  ).default
  const storybookMain = (
    await vi.importActual<StorybookMainModule>(
      '../../apps/storybook/.storybook/main',
    )
  ).default
  const storybookVite = await storybookMain.viteFinal({ plugins: [] })
  const storybookVitest = (
    await vi.importActual<ConfigModule>('../../apps/storybook/vitest.config')
  ).default

  for (const config of [webConfig, storybookVite, storybookVitest]) {
    const plugin = await babelPluginFrom(config)
    await expect(buildFixture(todoErrorComponent, plugin)).rejects.toThrow(
      /Handle YieldExpression/,
    )
  }
})
