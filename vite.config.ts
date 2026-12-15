/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const API = 'http://localhost:3001'

export default defineConfig({
  plugins: [react()],
  server: {
    // OAuth 콜백과 API를 개발 서버(5173)와 같은 주소에서 받도록 프록시 → 세션 쿠키가 그대로 유지된다
    proxy: { '/api': API, '/auth': API },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
})
