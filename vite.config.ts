import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { fileURLToPath, URL } from 'node:url'

// 输出单个 index.html：所有 JS/CSS 内联，可直接双击打开（file://）离线使用
export default defineConfig({
  base: './',
  plugins: [vue(), viteSingleFile()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2020', cssCodeSplit: false, assetsInlineLimit: 100000000 },
  test: { include: ['tests/**/*.test.ts'] },
} as any)
