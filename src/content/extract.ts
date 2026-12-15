import type { EmailData, FetchImageResult, Message, Person } from '../shared/types';
import { SEL, q, qa } from './gmail-selectors';

function person(el: Element | null): Person {
  if (!el) return { name: '', email: '' };
  const email = el.getAttribute('email') ?? '';
  const name = el.getAttribute('name') || el.textContent?.trim() || email;
  return { name, email };
}

async function fetchAsDataUrl(url: string): Promise<string | null> {
  if (!url || url.startsWith('data:')) return url || null;
  try {
    const res: FetchImageResult = await chrome.runtime.sendMessage({ type: 'fetchImage', url } satisfies Message);
    return res?.ok && res.dataUrl ? res.dataUrl : null;
  } catch {
    return null;
  }
}

/** 以有限併發數把內文圖片換成 data URL，避免匯出時跨網域失敗 */
async function inlineImages(root: HTMLElement): Promise<void> {
  const imgs = [...root.querySelectorAll('img')];
  let i = 0;
  const worker = async () => {
    while (i < imgs.length) {
      const img = imgs[i++];
      const src = img.getAttribute('src') ? new URL(img.getAttribute('src')!, location.href).href : '';
      const data = await fetchAsDataUrl(src);
      img.removeAttribute('srcset');
      if (data) img.setAttribute('src', data);
      else {
        img.removeAttribute('src');
        img.setAttribute('data-gms-broken', '1');
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

export async function extractEmail(message: HTMLElement): Promise<EmailData> {
  const body = q(message, SEL.body);
  if (!body) throw new Error('找不到信件內文，Gmail 介面可能已改版。');

  const clone = body.cloneNode(true) as HTMLElement;
  for (const s of SEL.bodyJunk) clone.querySelectorAll(s).forEach((el) => el.remove());
  await inlineImages(clone);

  const dateEl = q(message, SEL.date);
  const avatarEl = q<HTMLImageElement>(message, SEL.avatar);
  const avatarSrc = avatarEl?.src ?? '';

  return {
    subject: q(document, SEL.subject)?.textContent?.trim() ?? '',
    from: person(q(message, SEL.sender)),
    to: qa(message, SEL.recipients).map(person).filter((p) => p.email),
    date: dateEl?.getAttribute('title') || dateEl?.textContent?.trim() || '',
    avatar: (await fetchAsDataUrl(avatarSrc)) ?? '',
    bodyHtml: clone.innerHTML,
    sourceUrl: location.href,
  };
}
