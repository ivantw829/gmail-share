import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

export default defineManifest({
  manifest_version: 3,
  name: 'Gmail Share：信件轉圖片',
  description: '把 Gmail 信件轉成精美可分享的 PNG，並可遮蔽機密段落。',
  version: pkg.version,
  icons: {
    16: 'icons/icon16.png',
    32: 'icons/icon32.png',
    48: 'icons/icon48.png',
    128: 'icons/icon128.png',
  },
  permissions: ['storage', 'downloads', 'clipboardWrite'],
  host_permissions: [
    'https://mail.google.com/*',
    'https://*.googleusercontent.com/*',
    'https://*.gstatic.com/*',
    'https://*.google.com/*',
  ],
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: ['https://mail.google.com/*'],
      js: ['src/content/index.ts'],
      run_at: 'document_idle',
    },
  ],
});
