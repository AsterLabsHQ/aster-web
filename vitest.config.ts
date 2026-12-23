import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    setupFiles: ['apps/web/src/validation.ts'],
    maxWorkers: 2,
    // Some tests compile a whole package. A busy machine needs longer for it.
    testTimeout: 30_000,
  },
})
