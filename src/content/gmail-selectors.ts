/**
 * Gmail 的 class 名稱是混淆過的短字串，改版時只需要更新這個檔案。
 * 每個欄位都列出多個候選，依序嘗試。
 */
export const SEL = {
  /** 展開中的單封信件容器（對話串中的每一封） */
  message: ['div.adn'],
  /** 對話主旨（整個頁面只有一個） */
  subject: ['h2.hP'],
  /** 寄件人，具有 email / name 屬性 */
  sender: ['span.gD[email]', 'span[email].gD'],
  /** 收件人列中的每個人 */
  recipients: ['span.hb span.g2[email]', 'span.hb [email]'],
  /** 日期，title 屬性為完整時間 */
  date: ['span.g3[title]', 'span.g3'],
  /** 寄件人頭像 */
  avatar: ['img.ajn', 'img.aFx'],
  /** 內文 */
  body: ['div.a3s'],
  /** 按鈕放置位置：信件標頭右側的動作區 */
  actionArea: ['td.acX', 'td.gH', 'div.gK'],
  /** 內文中不該出現在圖片裡的元素（「…」展開鈕、隱藏追蹤像素等） */
  bodyJunk: ['div.adm', 'div.ajR', 'div.yj6qo', 'img[width="1"]', 'img[height="1"]'],
} as const;

export function q<T extends Element = HTMLElement>(
  root: ParentNode,
  candidates: readonly string[],
): T | null {
  for (const s of candidates) {
    const el = root.querySelector<T>(s);
    if (el) return el;
  }
  return null;
}

export function qa<T extends Element = HTMLElement>(
  root: ParentNode,
  candidates: readonly string[],
): T[] {
  for (const s of candidates) {
    const list = root.querySelectorAll<T>(s);
    if (list.length) return [...list];
  }
  return [];
}
