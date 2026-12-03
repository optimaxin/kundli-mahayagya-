import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// UI tests only (tests/ui). The plain-Node unit tests (tests/*.test.mjs) run with `node --test`.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['tests/ui/**/*.test.jsx'],
    setupFiles: ['tests/ui/setup.js'],
    css: false,
    testTimeout: 15000,
  },
})
