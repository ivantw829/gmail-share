import { STORAGE_PREFIX, type FetchImageResult, type Message } from '../shared/types';
import { MAX_IMAGE_BYTES, fitWidth, isAllowedImageUrl } from './images';

async function blobToDataUrl(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < buf.length; i += step) {
    bin += String.fromCharCode(...buf.subarray(i, i + step));
  }
  return `data:${blob.type || 'image/png'};base64,${btoa(bin)}`;
}

/** 太寬或太大的圖片先縮小，匯出時看不出差別，但能避免信件超過暫存上限 */
async function shrink(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/svg+xml') return blob;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(blob);
  } catch {
    return blob; // 解不開的格式就保留原檔
  }
  try {
    const size = fitWidth(bmp.width, bmp.height);
    if (size.width === bmp.width && blob.size <= MAX_IMAGE_BYTES) return blob;
    const canvas = new OffscreenCanvas(size.width, size.height);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, size.width, size.height);
    const out = await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
    return out.size < blob.size ? out : blob;
  } finally {
    bmp.close();
  }
}

/** 圖片抓太久就放棄，改顯示佔位框，避免一直停在「擷取中」 */
const FETCH_TIMEOUT_MS = 10_000;

async function fetchImage(url: string): Promise<FetchImageResult> {
  if (!isAllowedImageUrl(url)) return { ok: false };
  try {
    const res = await fetch(url, { credentials: 'include', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) return { ok: false };
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return { ok: false };
    return { ok: true, dataUrl: await blobToDataUrl(await shrink(blob)) };
  } catch {
    return { ok: false };
  }
}

const KEEP = 3;

/** storage.session 上限約 10 MB，只保留最近幾封，空間不足時全部清掉再試一次 */
async function storeEmail(data: unknown): Promise<string> {
  const key = `${STORAGE_PREFIX}${Date.now().toString(36).padStart(10, '0')}-${crypto.randomUUID().slice(0, 8)}`;
  const old = Object.keys(await chrome.storage.session.get(null))
    .filter((k) => k.startsWith(STORAGE_PREFIX))
    .sort();
  const stale = old.slice(0, Math.max(0, old.length - (KEEP - 1)));
  if (stale.length) await chrome.storage.session.remove(stale);
  try {
    await chrome.storage.session.set({ [key]: data });
  } catch {
    await chrome.storage.session.remove(old);
    try {
      await chrome.storage.session.set({ [key]: data });
    } catch {
      throw new Error('這封信的圖片太多或太大，超過瀏覽器的暫存上限（10 MB），無法轉換。');
    }
  }
  return key;
}

chrome.runtime.onMessage.addListener((msg: Message, sender, sendResponse) => {
  if (msg.type === 'fetchImage') {
    fetchImage(msg.url).then(sendResponse);
    return true; // 非同步回應
  }
  if (msg.type === 'openEditor') {
    storeEmail(msg.data)
      .then((key) => {
        const url = chrome.runtime.getURL(`src/editor/index.html?key=${encodeURIComponent(key)}`);
        return chrome.tabs.create({ url, index: (sender.tab?.index ?? 0) + 1 });
      })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    return true;
  }
  return false;
});
