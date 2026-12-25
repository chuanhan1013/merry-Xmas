import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  server: { hmr: false, host: '127.0.0.1' },
  build: { outDir: 'docs', emptyOutDir: true, target: 'es2020', assetsInlineLimit: 2048, chunkSizeWarningLimit: 1500 },
})
