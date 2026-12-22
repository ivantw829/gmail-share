import type { EmailData, FetchImageResult, Message, Person } from '../shared/types';
import { cssUrls, replaceCssUrls } from './css-urls';
import { SEL, q, qa } from './gmail-selectors';

const CONCURRENCY = 6;

function person(el: Element | null): Person {
  if (!el) return { name: '', email: '' };
  const email = el.getAttribute('email') ?? '';
  const name = el.getAttribute('name') || el.textContent?.trim() || email;
  return { name, email };
}

function absolute(url: string): string {
  try {
    return new URL(url, location.href).href;
  } catch {
    return '';
  }
}

async function fetchAsDataUrl(url: string): Promise<string | null> {
  if (url.startsWith('data:image/')) return url;
  if (!url.startsWith('https:')) return null; // 可用的網域由 background 檢查
  try {
    const res: FetchImageResult = await chrome.runtime.sendMessage({ type: 'fetchImage', url } satisfies Message);
    return res?.ok && res.dataUrl ? res.dataUrl : null;
  } catch {
    return null;
  }
}

/** 以有限併發數抓圖，同一個網址只抓一次 */
async function fetchAll(urls: Iterable<string>): Promise<Map<string, string | null>> {
  const queue = [...new Set(urls)].filter(Boolean);
  const done = new Map<string, string | null>();
  const worker = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) done.set(url, await fetchAsDataUrl(url));
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return done;
}

/**
 * 把內文用到的圖片（<img>、行內樣式背景、background 屬性）換成 data URL。
 * 這樣編輯器不需要對外連線，匯出時也不會遇到跨網域限制。抓不到的一律移除。
 */
export async function inlineImages(root: HTMLElement): Promise<void> {
  const imgs = [...root.querySelectorAll('img')];
  const styled = [...root.querySelectorAll<HTMLElement>('[style*="url(" i]')];
  const attrs = [...root.querySelectorAll<HTMLElement>('[background]')];

  const srcOf = (img: Element) => absolute(img.getAttribute('src') || '');
  const data = await fetchAll([
    ...imgs.filter((i) => i.getAttribute('src')).map(srcOf),
    ...styled.flatMap((el) => cssUrls(el.getAttribute('style')!).map(absolute)),
    ...attrs.map((el) => absolute(el.getAttribute('background')!)),
  ]);

  for (const img of imgs) {
    const src = img.getAttribute('src') ? data.get(srcOf(img)) : null;
    img.removeAttribute('srcset');
    if (src) img.setAttribute('src', src);
    else img.removeAttribute('src');
  }
  for (const el of styled) {
    el.setAttribute('style', replaceCssUrls(el.getAttribute('style')!, (url) => data.get(absolute(url)) ?? null));
  }
  for (const el of attrs) {
    const src = data.get(absolute(el.getAttribute('background')!));
    el.removeAttribute('background');
    if (src && !el.style.backgroundImage) el.style.backgroundImage = `url("${src}")`;
  }
}

export async function extractEmail(message: HTMLElement): Promise<EmailData> {
  const body = q(message, SEL.body);
  if (!body) throw new Error('找不到信件內文，Gmail 介面可能已改版。');

  // 放進沒有畫面的文件再處理，改寫圖片網址時才不會在 Gmail 頁面觸發載入
  const clone = document.implementation.createHTMLDocument('').importNode(body, true);
  for (const s of SEL.bodyJunk) clone.querySelectorAll(s).forEach((el) => el.remove());

  const dateEl = q(message, SEL.date);
  const avatarSrc = q<HTMLImageElement>(message, SEL.avatar)?.src ?? '';
  const [avatar] = await Promise.all([fetchAsDataUrl(avatarSrc), inlineImages(clone)]);

  return {
    subject: q(document, SEL.subject)?.textContent?.trim() ?? '',
    from: person(q(message, SEL.sender)),
    to: qa(message, SEL.recipients).map(person).filter((p) => p.email),
    date: dateEl?.getAttribute('title') || dateEl?.textContent?.trim() || '',
    avatar: avatar ?? '',
    bodyHtml: clone.innerHTML,
  };
}
