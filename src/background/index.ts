import { STORAGE_PREFIX, type FetchImageResult, type Message } from '../shared/types';

async function blobToDataUrl(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < buf.length; i += step) {
    bin += String.fromCharCode(...buf.subarray(i, i + step));
  }
  return `data:${blob.type || 'image/png'};base64,${btoa(bin)}`;
}

async function fetchImage(url: string): Promise<FetchImageResult> {
  try {
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) return { ok: false };
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return { ok: false };
    return { ok: true, dataUrl: await blobToDataUrl(blob) };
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
    await chrome.storage.session.set({ [key]: data });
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
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
  return false;
});
