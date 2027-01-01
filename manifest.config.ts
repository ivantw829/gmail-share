import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

/** 會讀取信件圖片的網域。Gmail 會把信件裡的外部圖片都轉由 googleusercontent 提供 */
const IMAGE_HOSTS = ['https://mail.google.com', 'https://*.googleusercontent.com', 'https://*.gstatic.com'];

/**
 * 由瀏覽器強制執行的連線限制：除了上面的圖片網域，擴充功能不能連到任何地方。
 * 編輯器頁面另有更嚴格的限制，見 vite.config.ts。
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", // 信件內文的行內樣式需要
  "img-src 'self' data: blob:",
  `connect-src 'self' data: blob: ${IMAGE_HOSTS.join(' ')}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineManifest<string>((env) => ({
  manifest_version: 3,
  name: 'Gmail Share：信件轉圖片',
  description: '把 Gmail 信件轉成精美可分享的 PNG，並可遮蔽機密段落。',
  version: pkg.version,
  minimum_chrome_version: '112', // storage.session 從這一版起才有 10 MB
  icons: {
    16: 'icons/icon16.png',
    32: 'icons/icon32.png',
    48: 'icons/icon48.png',
    128: 'icons/icon128.png',
  },
  permissions: ['storage', 'downloads', 'clipboardWrite'],
  host_permissions: IMAGE_HOSTS.map((h) => `${h}/*`),
  // 開發模式的熱更新需要連到本機伺服器，所以只在正式建置時套用
  ...(env.command === 'build' ? { content_security_policy: { extension_pages: CSP } } : {}),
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
}));
