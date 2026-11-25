import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Client tests only. Worker tests (@cloudflare/vitest-pool-workers)
// get their own config in Phase 1.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**'],
  },
})
