import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
      '/webhook': 'http://localhost:3001',
      '/webhooks': 'http://localhost:3001',
      '/connect': 'http://localhost:3001',
      '/join': 'http://localhost:3001',
    }
  }
})