import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { papuaWebosFsPlugin } from './vite-plugin-papua-webos-fs.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    papuaWebosFsPlugin(),
  ],
  css: {
    lightningcss: {
      // 98.css contains `@media (not(hover))` which lightningcss rejects in strict mode
      errorRecovery: true,
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
