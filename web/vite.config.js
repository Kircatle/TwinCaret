import { defineConfig } from 'vite'

export default defineConfig({
  esbuild: { jsxFactory: 'h', jsxFragment: 'Fragment' },
  server: {
    proxy: {
      '/api/': {
        target: process.env.BACKEND_URL || 'http://127.0.0.1:8081',
        changeOrigin: true,
        ws: true,
      },
    },
  },
})
