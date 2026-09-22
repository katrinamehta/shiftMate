/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    watch: {
      // Bind-mounted volumes on Docker Desktop for Windows don't propagate
      // native filesystem events into the container, so HMR needs polling.
      usePolling: true,
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // Serves `npm run test:ui`. Vitest's default (51204) falls in a port range
    // Windows reserves for Hyper-V/WSL, so binding to it fails with EACCES.
    api: { port: 5175, strictPort: true },
  },
})
