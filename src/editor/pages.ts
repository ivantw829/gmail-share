export interface Page {
  top: number;
  height: number;
}

export interface Box {
  top: number;
  bottom: number;
}

/**
 * 決定長信要從哪裡切開。盡量切在兩行文字之間，不切過文字或圖片；
 * 只有單一內容比半頁還高（例如一張長圖）時才會直接切過去。
 */
export function planPages(total: number, max: number, boxes: Box[]): Page[] {
  const pages: Page[] = [];
  let top = 0;
  while (total - top > max) {
    const limit = top + max;
    let cut = limit;
    for (let moved = true; moved; ) {
      moved = false;
      for (const b of boxes) {
        if (b.top < cut && b.bottom > cut) {
          cut = b.top;
          moved = true;
        }
      }
    }
    if (cut < top + max / 2) {
      cut = limit;
    } else if (cut < limit) {
      // 往上退到行距中間，下一頁的第一行才不會緊貼邊緣
      const above = boxes.reduce((m, b) => (b.bottom <= cut ? Math.max(m, b.bottom) : m), top);
      cut = Math.max(Math.ceil(above), Math.floor(Math.max((above + cut) / 2, cut - 16)));
    }
    pages.push({ top, height: cut - top });
    top = cut;
  }
  pages.push({ top, height: total - top });
  return pages;
}

/** 量出預覽中每一行文字與每張圖片的上下緣 */
export function measureBoxes(frame: HTMLElement): Box[] {
  const base = frame.getBoundingClientRect().top;
  const boxes: Box[] = [];
  const add = (r: DOMRect) => {
    if (r.height) boxes.push({ top: r.top - base, bottom: r.bottom - base });
  };
  const range = document.createRange();
  const walker = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!(n as Text).data.trim()) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) add(r);
  }
  frame.querySelectorAll('img, .redact-img, .img-placeholder, .avatar').forEach((e) => add(e.getBoundingClientRect()));
  return boxes;
}
