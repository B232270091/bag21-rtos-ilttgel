import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' — dist/ хавтсыг ямар ч локал замаас серверлэх боломжтой
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1200 },
  preview: { port: 4173, host: true },
  server: { port: 5173, host: true },
})
