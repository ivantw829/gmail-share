import type { Page } from './pages';
import baseCss from './styles/base.css?inline';
import darkCss from './themes/dark.css?inline';
import gmailCss from './themes/gmail.css?inline';
import paperCss from './themes/paper.css?inline';

export const PIXEL_RATIO = 2;

/** 瀏覽器的畫布單邊上限是 16384 px，超過就只能縮小，所以改成切開 */
export const MAX_PAGE_HEIGHT = 16384 / PIXEL_RATIO;

const CSS_TEXT = [baseCss, darkCss, paperCss, gmailCss].join('\n');

/** XML 不允許的控制字元，留著會讓整張圖片無法載入 */
const INVALID_XML = /[\x00-\x08\x0b\x0c\x0e-\x1f\u{FFFE}\u{FFFF}]/gu;

/**
 * 把預覽轉成可以放進 SVG 的 XHTML。
 * 圖片都已內嵌、樣式都在上面四個檔案裡，所以帶著同一份樣式就能畫出和預覽一樣的結果。
 */
export function serializeFrame(frame: HTMLElement): string {
  const clone = frame.cloneNode(true) as HTMLElement;
  clone.classList.add('exporting'); // 拿掉編輯用的提示樣式
  clone.style.margin = '0'; // 預覽用 margin: 0 auto 置中，匯出時要歸零，否則內容會往右偏並被裁切
  const style = document.createElement('style');
  style.textContent = CSS_TEXT;
  clone.prepend(style);
  return new XMLSerializer().serializeToString(clone).replace(INVALID_XML, '');
}

async function drawPage(body: string, width: number, total: number, page: Page): Promise<Blob> {
  const w = width * PIXEL_RATIO;
  const h = page.height * PIXEL_RATIO;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 ${page.top} ${width} ${page.height}">` +
    `<foreignObject x="0" y="0" width="${width}" height="${total}">${body}</foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(img, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('無法產生圖片');
  return blob;
}

/** 依序畫出每一頁 */
export async function renderPages(frame: HTMLElement, pages: Page[]): Promise<Blob[]> {
  const { clientWidth, clientHeight } = frame;
  const body = serializeFrame(frame);
  const blobs: Blob[] = [];
  for (const page of pages) blobs.push(await drawPage(body, clientWidth, clientHeight, page));
  return blobs;
}

export function safeFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|~]|\p{C}/gu, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+/, ''); // 開頭是點會變成隱藏檔
  return [...cleaned].slice(0, 80).join('').replace(/[\s.]+$/, '') || 'gmail-share';
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function pageFilenames(baseName: string, count: number, time = stamp()): string[] {
  const base = `${safeFilename(baseName)}_${time}`;
  if (count === 1) return [`${base}.png`];
  const width = String(count).length;
  return Array.from({ length: count }, (_, i) => `${base}_${String(i + 1).padStart(width, '0')}.png`);
}

export async function downloadPngs(blobs: Blob[], baseName: string): Promise<void> {
  const names = pageFilenames(baseName, blobs.length);
  for (const [i, blob] of blobs.entries()) {
    const url = URL.createObjectURL(blob);
    // 給下載一點時間讀取 blob
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    await chrome.downloads.download({ url, filename: names[i], saveAs: false });
  }
}

export async function copyPng(blobPromise: Promise<Blob>): Promise<void> {
  // 傳入 Promise 可在產圖期間保留使用者手勢，避免剪貼簿權限失敗
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
}
