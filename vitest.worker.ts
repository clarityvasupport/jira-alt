import { defineConfig } from 'vitest/config'
import { cloudflareTest } from '@cloudflare/vitest-plugin'

// Worker tests run against a real local D1 via @cloudflare/vitest-plugin (cloudflare pool).
// Run with: vitest run --config vitest.worker.ts
export default defineConfig({
  plugins: [cloudflareTest({})],
  test: {
    include: ['src/**/*.worker.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
  },
})