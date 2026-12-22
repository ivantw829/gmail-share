import { defineConfig } from 'vite';

// 把首頁試玩區打包成 docs/demo.js。docs/ 的其他檔案都是手寫的，不能清空
export default defineConfig({
  build: {
    outDir: 'docs',
    emptyOutDir: false,
    copyPublicDir: false,
    lib: { entry: 'src/site/demo.ts', formats: ['iife'], name: 'GmailShareDemo', fileName: () => 'demo.js' },
  },
});
