import { defineConfig } from 'vitest/config';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.config.ts';

export default defineConfig({
  plugins: [crx({ manifest })],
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
  },
});
