import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    setupFiles: ['apps/web/src/validation.ts'],
    maxWorkers: 2,
  },
})
