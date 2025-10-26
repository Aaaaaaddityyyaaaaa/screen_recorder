import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(),tailwindcss()],
  build: {
    target: 'esnext', // modern Electron supports latest JS
  },
  server: {
    port: 5173, // default Vite port, used in dev
  },
  resolve: {
    alias: {
      // Optional: if you need Node polyfills, configure here
    },
  },
})
