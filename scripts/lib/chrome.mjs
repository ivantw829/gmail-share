// 用除錯管道操作本機 Chrome 的最小工具，不需要額外套件。每次都使用全新的暫時設定檔。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

export async function launch() {
  const bin = CANDIDATES.find((p) => p && existsSync(p));
  if (!bin) throw new Error('找不到 Chrome，請用 CHROME_PATH 指定執行檔位置');
  const dir = mkdtempSync(join(tmpdir(), 'gmail-share-e2e-'));
  // 下載資料夾寫在設定檔裡；若改用除錯協定指定，Chrome 會忽略擴充功能給的檔名
  const downloads = join(dir, 'downloads');
  mkdirSync(downloads);
  mkdirSync(join(dir, 'Default'));
  writeFileSync(
    join(dir, 'Default', 'Preferences'),
    JSON.stringify({ download: { default_directory: downloads, prompt_for_download: false } }),
  );
  const child = spawn(
    bin,
    [
      '--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
      `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--lang=zh-TW',
      '--disable-background-networking', '--disable-component-update', '--disable-sync', 'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  );

  let id = 0;
  let buffer = '';
  const waiting = new Map();
  const listeners = new Set();
  child.stdio[4].setEncoding('utf8').on('data', (chunk) => {
    buffer += chunk;
    for (let i = buffer.indexOf('\0'); i !== -1; i = buffer.indexOf('\0')) {
      const msg = JSON.parse(buffer.slice(0, i));
      buffer = buffer.slice(i + 1);
      if (msg.id) {
        const { resolve, reject, method } = waiting.get(msg.id);
        waiting.delete(msg.id);
        if (msg.error) reject(new Error(`${method}: ${msg.error.message}`));
        else resolve(msg.result);
      } else listeners.forEach((fn) => fn(msg));
    }
  });

  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      waiting.set(++id, { resolve, reject, method });
      child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });

  /** 連上一個分頁或 service worker */
  async function attach(targetId) {
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const session = {
      targetId,
      send: (method, params) => send(method, params, sessionId),
      on: (method, fn) => listeners.add((m) => m.sessionId === sessionId && m.method === method && fn(m.params)),
      async eval(expression) {
        const r = await session.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      },
      async waitFor(expression, ms = 10_000) {
        const end = Date.now() + ms;
        while (Date.now() < end) {
          const v = await session.eval(expression).catch(() => null);
          if (v) return v;
          await new Promise((r) => setTimeout(r, 50));
        }
        throw new Error(`等不到：${expression}`);
      },
      size: (width, height, { scale = 1, mobile = false, dark = false } = {}) =>
        Promise.all([
          session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile }),
          session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] }),
        ]),
      async screenshot({ format = 'png', quality, fullPage = false } = {}) {
        const { data } = await session.send('Page.captureScreenshot', {
          format, quality, captureBeyondViewport: fullPage,
          ...(fullPage ? { clip: { x: 0, y: 0, scale: 1, ...(await session.eval('({width: innerWidth, height: document.documentElement.scrollHeight})')) } } : {}),
        });
        return Buffer.from(data, 'base64');
      },
    };
    await session.send('Runtime.enable');
    return session;
  }

  async function open(url = 'about:blank') {
    const { targetId } = await send('Target.createTarget', { url });
    const page = await attach(targetId);
    await page.send('Page.enable');
    return page;
  }

  async function findTarget(test, ms = 10_000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const hit = (await send('Target.getTargets')).targetInfos.find(test);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('等不到目標分頁');
  }

  async function close() {
    const exited = new Promise((r) => (child.exitCode === null ? child.once('exit', r) : r()));
    send('Browser.close').catch(() => {});
    // Chrome 偶爾關不掉，等 5 秒就強制結束，測試才不會一直卡住
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
    await exited;
    clearTimeout(timer);
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }

  return { downloads, send, attach, open, findTarget, close };
}
