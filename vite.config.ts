import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.config.ts';

/** 編輯器頁面會拿到完整信件，所以完全禁止對外連線，只留 html-to-image 需要的 data: 與 blob: */
const editorCsp: Plugin = {
  name: 'editor-csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: "connect-src 'self' data: blob:" },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({
  plugins: [crx({ manifest }), editorCsp],
  build: {
    rollupOptions: {
      input: {
        editor: 'src/editor/index.html',
      },
    },
  },
  server: {
    cors: { origin: [/chrome-extension:\/\//] },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
  },
});
