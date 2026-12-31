import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The site is deployed under https://sanityosrs.com/bingo/, so production
// builds must use /bingo/ as the asset base. In dev we serve at the root
// (a subpath base breaks Vite's dev module serving), and the router basename
// in main.jsx adapts via import.meta.env.BASE_URL.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/bingo/' : '/',
  plugins: [react()],
  server: {
    // Forward /api and /auth to the live backend during local development.
    // (No Flask setup needed locally.) To develop against a local Flask
    // instance instead, change both targets to http://localhost:5000.
    proxy: {
      '/api': {
        target: 'https://sanityosrs.com',
        changeOrigin: true,
      },
      '/auth': {
        target: 'https://sanityosrs.com',
        changeOrigin: true,
      },
    },
  },
}))
