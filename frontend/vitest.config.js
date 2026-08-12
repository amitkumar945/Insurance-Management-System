import { defineConfig } from 'vitest/config'

// Tests do not need Fast Refresh, so JSX is handled by esbuild's automatic
// runtime instead of pulling the full React plugin into the test pipeline.
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
  },
})
