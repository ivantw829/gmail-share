import { toBlob } from 'html-to-image';

const PIXEL_RATIO = 2;

export async function renderPng(frame: HTMLElement): Promise<Blob> {
  // 匯出時暫時拿掉編輯用的樣式（hover 外框等）
  frame.classList.add('exporting');
  try {
    const blob = await toBlob(frame, {
      pixelRatio: PIXEL_RATIO,
      cacheBust: false,
      // 避免 html-to-image 嘗試抓 Google 字型等外部樣式
      skipFonts: true,
      // 預覽用 margin: 0 auto 置中，複製到圖片時要歸零，否則內容會往右偏並被裁切
      style: { margin: '0' },
    });
    if (!blob) throw new Error('無法產生圖片');
    return blob;
  } finally {
    frame.classList.remove('exporting');
  }
}

export function safeFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'gmail-share';
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export async function downloadPng(blob: Blob, baseName: string): Promise<void> {
  const url = URL.createObjectURL(blob);
  try {
    await chrome.downloads.download({ url, filename: `${safeFilename(baseName)}_${stamp()}.png`, saveAs: false });
  } finally {
    // 給下載一點時間讀取 blob
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

export async function copyPng(blobPromise: Promise<Blob>): Promise<void> {
  // 傳入 Promise 可在產圖期間保留使用者手勢，避免剪貼簿權限失敗
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
}
