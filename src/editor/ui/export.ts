import { MAX_PAGE_HEIGHT, PIXEL_RATIO, copyPng, downloadPngs, renderPages } from '../export';
import { measureBoxes, planPages, type Page } from '../pages';
import type { Settings } from '../render';
import { $, toast } from './dom';

/** 分頁時每頁的高寬比，接近直式 A4 */
const PAGE_RATIO = Math.SQRT2;

/** 匯出按鈕與張數、尺寸提示。回傳的函式在版面改變時呼叫 */
export function setupExport(frame: HTMLElement, settings: () => Settings, baseName: () => string): () => void {
  const downloadBtn = $<HTMLButtonElement>('download-btn');
  const copyBtn = $<HTMLButtonElement>('copy-btn');
  const note = $('export-note');
  let busy = false;

  function plan(): Page[] {
    const total = frame.clientHeight;
    const max = settings().paged ? Math.round(frame.clientWidth * PAGE_RATIO) : MAX_PAGE_HEIGHT;
    return planPages(total, max, total > max ? measureBoxes(frame) : []);
  }

  function refresh() {
    if (busy) return;
    const n = plan().length;
    const px = (v: number) => v * PIXEL_RATIO;
    downloadBtn.disabled = false;
    copyBtn.disabled = n > 1;
    downloadBtn.textContent = n > 1 ? `下載 ${n} 張 PNG` : '下載 PNG';
    if (n === 1) note.textContent = `${px(frame.clientWidth)} × ${px(frame.clientHeight)} px`;
    else if (settings().paged) note.textContent = `會切成 ${n} 張。剪貼簿一次只能放一張，要複製請改選單張。`;
    else note.textContent = `這封信太長，無法放進單張圖片，會切成 ${n} 張下載，不能直接複製。`;
  }

  async function run(btn: HTMLButtonElement, fn: () => Promise<void>) {
    busy = true;
    downloadBtn.disabled = copyBtn.disabled = true;
    btn.textContent = '產生中…';
    getSelection()?.removeAllRanges();
    try {
      await fn();
    } catch (err) {
      console.error(err);
      toast(`失敗：${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      busy = false;
      copyBtn.textContent = '複製圖片';
      refresh();
    }
  }

  downloadBtn.addEventListener('click', () =>
    run(downloadBtn, async () => {
      const blobs = await renderPages(frame, plan());
      await downloadPngs(blobs, baseName());
      toast(blobs.length > 1 ? `已開始下載 ${blobs.length} 張 PNG` : '已開始下載 PNG');
    }),
  );
  copyBtn.addEventListener('click', () =>
    run(copyBtn, async () => {
      await copyPng(renderPages(frame, plan()).then(([blob]) => blob));
      toast('圖片已複製到剪貼簿');
    }),
  );

  new ResizeObserver(refresh).observe(frame);
  return refresh;
}
