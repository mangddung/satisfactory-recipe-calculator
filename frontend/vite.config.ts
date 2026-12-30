import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // 단일 HTML 버전은 JS·CSS 만 만들고 HTML 은 scripts/build-html.mjs 가 조립
  build: mode === 'standalone' ? { rolldownOptions: { input: 'src/standalone/main.tsx' } } : {},
  server: {
    host: '0.0.0.0',
    port: 3000,
    watch: {
      usePolling: true,
      interval: 300,
    },
    proxy: {
      '/api': process.env.BACKEND_URL ?? 'http://localhost:5000',
    },
  },
}))
