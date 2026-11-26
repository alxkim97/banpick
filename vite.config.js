import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'fs'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)))

export default defineConfig({
  // Relative asset paths so the Electron build can load dist/index.html off disk (file://).
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react()],
  server: {
    host: true,
    watch: { ignored: ['**/release/**', '**/dist/**'] },
    // In dev, /api/stats goes straight to Tencent (the browser can't call it directly).
    // On Vercel the same path is api/stats.js; in the Windows app it is the main process.
    proxy: {
      '/api/stats': {
        target: 'https://mlol.qt.qq.com',
        changeOrigin: true,
        rewrite: () => '/go/lgame_battle_info/hero_rank_list_v2',
      },
    },
  },
})
