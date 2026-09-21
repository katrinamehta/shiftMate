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
})
