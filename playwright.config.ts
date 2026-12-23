import { defineConfig } from '@playwright/test'
// Firefox takes the space for an underline from the last font of the list too.
// Windows 11 has another Chinese system font than Windows Server, which moved
// titles by one pixel.
const systemFonts = {
  'font.name-list.sans-serif.zh-CN': 'Microsoft YaHei',
  'font.name-list.monospace.zh-CN': 'Microsoft YaHei',
}
const full = process.env.MATRIX === 'full'
export default defineConfig({
  testDir: 'tests/browser',
  globalSetup: './tests/serve.mjs',
  fullyParallel: true,
  workers: 1,
  updateSnapshots: 'none',
  forbidOnly: true,
  reporter:
    process.env.SHARD_OUTPUT !== undefined
      ? [['json', { outputFile: process.env.SHARD_OUTPUT }]]
      : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    locale: 'en-US',
    timezoneId: 'UTC',
    viewport: { width: 800, height: 600 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  },
  snapshotPathTemplate: '{testDir}/baselines/{projectName}/{arg}{ext}',
  projects: (['chromium', 'firefox', 'webkit'] as const)
    .filter(
      (name) => name === 'chromium' || full || process.env.MATRIX === 'smoke',
    )
    .map((browserName) => ({
      name: browserName,
      expect: {
        // The first page of a fresh Firefox or WebKit can block a busy machine
        // for more than five seconds.
        timeout: browserName === 'chromium' ? 5_000 : 10_000,
        toHaveScreenshot: { animations: 'disabled', maxDiffPixelRatio: 0.012 },
      },
      use: {
        browserName,
        // Partial raster blends old and new edge pixels, so the same page can
        // differ by one color level depending on what was painted before.
        launchOptions:
          browserName === 'chromium'
            ? { args: ['--disable-partial-raster'] }
            : browserName === 'firefox'
              ? { firefoxUserPrefs: systemFonts }
              : {},
      },
      ...(browserName === 'chromium'
        ? {}
        : {
            testIgnore: '**/network.spec.ts',
            grepInvert: /board touch @smoke/,
          }),
      ...(!full && browserName !== 'chromium' ? { grep: /@smoke/ } : {}),
    })),
})
