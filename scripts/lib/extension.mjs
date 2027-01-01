// 在暫時的 Chrome 裡載入 dist/，並攔截所有網路請求，用假的 Gmail 頁面與圖片回應
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { launch } from './chrome.mjs';
import { gmailPage } from './gmail-fixture.mjs';

/** 產生單色 PNG */
function png(width, height, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    let c = 0xffffffff;
    for (const x of body) c = crcTable[(c ^ x) & 255] ^ (c >>> 8);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([r, g, b]))]);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    signature, chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array(height).fill(row)))), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const IMAGES = {
  '/big.png': png(3000, 1500, [20, 120, 200]),
  '/bg.png': png(200, 60, [250, 200, 80]),
  '/avatar.png': png(80, 80, [90, 160, 120]),
};

export async function start(body) {
  if (!existsSync('dist/manifest.json')) throw new Error('找不到 dist/，請先執行 npm run build');
  const chrome = await launch();
  const outside = []; // 沒有預期到的對外請求

  /** 攔截分頁或 service worker 的請求 */
  async function intercept(session) {
    session.on('Fetch.requestPaused', ({ requestId, request }) => {
      const url = new URL(request.url);
      if (url.pathname === '/hang.png') return; // 模擬一直沒有回應的圖片
      let reply = { code: 404 };
      if (url.host === 'mail.google.com') {
        reply = { code: 200, type: 'text/html; charset=utf-8', data: Buffer.from(url.pathname === '/mail/u/0/' ? gmailPage(body) : '') };
      } else if (url.host === 'ci3.googleusercontent.com') {
        if (IMAGES[url.pathname]) reply = { code: 200, type: 'image/png', data: IMAGES[url.pathname] };
      } else outside.push(request.url);
      session.send('Fetch.fulfillRequest', {
        requestId,
        responseCode: reply.code,
        responseHeaders: [{ name: 'content-type', value: reply.type ?? 'text/plain' }, { name: 'access-control-allow-origin', value: '*' }],
        body: (reply.data ?? Buffer.alloc(0)).toString('base64'),
      });
    });
    await session.send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
  }

  const { id } = await chrome.send('Extensions.loadUnpacked', { path: resolve('dist') });
  const gmail = await chrome.open();
  await intercept(gmail);
  const loadGmail = async () => {
    await gmail.send('Page.navigate', { url: 'about:blank' });
    await gmail.send('Page.navigate', { url: 'https://mail.google.com/mail/u/0/' });
    await gmail.waitFor("document.querySelector('.gms-btn')");
  };
  await loadGmail();
  const worker = await chrome.findTarget((t) => t.type === 'service_worker' && t.url.includes(id));
  await intercept(await chrome.attach(worker.targetId));

  const seen = new Set();
  return {
    chrome,
    gmail,
    outside,
    /** 換成另一封信 */
    async setBody(next) {
      body = next;
      await loadGmail();
    },
    /** 按下「分享成圖片」，回傳新開的編輯器分頁 */
    async openEditor({ width = 1440, height = 900, wait, ...options } = {}) {
      await gmail.eval("document.querySelector('.gms-btn').click()");
      const target = await chrome.findTarget(
        (t) => t.type === 'page' && t.url.includes(`${id}/src/editor`) && !seen.has(t.targetId),
        wait,
      );
      seen.add(target.targetId);
      const page = await chrome.attach(target.targetId);
      await page.send('Page.enable');
      await page.send('Page.bringToFront');
      await page.send('Network.enable');
      page.on('Network.requestWillBeSent', ({ request }) => /^http/.test(request.url) && outside.push(request.url));
      await page.size(width, height, options);
      await page.waitFor("!document.getElementById('download-btn').disabled");
      return page;
    },
  };
}
