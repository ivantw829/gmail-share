import DOMPurify from 'dompurify';
import type { EmailData, Person } from '../shared/types';
import { REDACT_CLASS, SKIP_ATTR } from './text-index';

export interface Settings {
  theme: 'paper' | 'dark' | 'gmail';
  width: number;
  showAvatar: boolean;
  showEmail: boolean;
  showTo: boolean;
  showDate: boolean;
  showQuote: boolean;
  showWatermark: boolean;
  /** 匯出時切成多張 */
  paged: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'paper',
  width: 820,
  showAvatar: true,
  showEmail: true,
  showTo: true,
  showDate: true,
  showQuote: false,
  showWatermark: false,
  paged: false,
};

/** 各家郵件軟體的引用區塊。Gmail 會在 id 前面加上前綴，所以用結尾比對 */
const QUOTE_SELECTORS = [
  '.gmail_quote',
  '.gmail_extra',
  '.h5',
  'blockquote[type="cite"]',
  '.moz-cite-prefix',
  '.yahoo_quoted',
  '[id$="divRplyFwdMsg"]',
  '[id$="divRplyFwdMsg"] ~ *',
  '[id$="appendonsend"] ~ *',
].join(',');

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

/** 頭像（照片網址或名字首字）由 syncAvatar 跟著寄件人名字一起隱藏，原本的內容記在這裡 */
const avatarContent = new WeakMap<Element, string>();

/** 1×1 透明圖片，用來換掉被隱藏的頭像照片 */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function avatar(data: EmailData): HTMLElement {
  if (data.avatar) {
    const img = el('img', 'avatar');
    img.src = data.avatar;
    avatarContent.set(img, data.avatar);
    img.alt = '';
    img.draggable = false;
    return img;
  }
  const name = data.from.name || data.from.email || '?';
  const letter = [...name.trim()][0]?.toUpperCase() ?? '?';
  const div = el('div', 'avatar avatar-letter', letter);
  div.setAttribute(SKIP_ATTR, '');
  avatarContent.set(div, letter);
  // 依名字固定取一個顏色
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) % 360;
  div.style.background = `hsl(${h} 55% 52%)`;
  return div;
}

function personNode(p: Person): HTMLElement {
  const span = el('span', 'person');
  span.append(el('span', 'person-name', p.name || p.email));
  if (p.email && p.name && p.name !== p.email) span.append(el('span', 'email', ` <${p.email}>`));
  return span;
}

/**
 * 清理內文。除了安全性，也要確保遮蔽後 DOM 裡不會殘留原文：
 * Gmail 的連結會在 title 與 data-saferedirecturl 重複一次網址，人名會帶 data-hovercard-id，所以一律移除。
 */
function sanitizeBody(html: string): DocumentFragment {
  const frag =
    DOMPurify.sanitize(html, {
      RETURN_DOM_FRAGMENT: true,
      USE_PROFILES: { html: true },
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
      FORBID_TAGS: [
        'style', 'form', 'input', 'button', 'textarea', 'select', 'option', 'datalist',
        'source', 'video', 'audio', 'track', 'map', 'area', 'dialog',
      ],
      FORBID_ATTR: [
        'href', 'title', 'background', 'srcset', 'cite', 'name', 'summary', 'usemap',
        'tabindex', 'contenteditable', 'popover', 'loading',
      ],
    }) ?? document.createDocumentFragment();

  const quotes = frag.querySelectorAll(QUOTE_SELECTORS);

  // 信件的 <style> 已移除，class 與 id 不再有作用，留著反而會撞到編輯器自己的樣式名稱
  frag.querySelectorAll('[class], [id]').forEach((e) => {
    e.removeAttribute('class');
    e.removeAttribute('id');
  });
  quotes.forEach((q) => q.classList.add('quoted'));
  frag.querySelectorAll('a').forEach((a) => a.classList.add('link'));

  // 只留已經內嵌的圖片，載入失敗的換成佔位框，避免破圖或對外連線
  frag.querySelectorAll('img').forEach((img) => {
    if (img.getAttribute('src')?.startsWith('data:image/')) img.draggable = false; // 拖曳圖片時改為選取
    else img.replaceWith(el('span', 'img-placeholder', '圖片無法載入'));
  });
  frag.querySelectorAll<HTMLElement>('[style*="url(" i]').forEach(({ style }) => {
    for (const prop of [...style]) {
      const urls = style.getPropertyValue(prop).match(/url\(\s*["']?[^)]{0,11}/gi) ?? [];
      if (!urls.every((u) => /^url\(\s*["']?data:image\//i.test(u))) style.removeProperty(prop);
    }
  });
  return frag;
}

/** 轉寄信的內容整段都在引用區塊裡，隱藏引用會變成空白信件 */
export function isOnlyQuoted(mail: HTMLElement): boolean {
  const body = mail.querySelector('.mail-body')!.cloneNode(true) as HTMLElement;
  if (!body.querySelector('.quoted')) return false;
  body.querySelectorAll('.quoted').forEach((q) => q.remove());
  return !body.textContent?.trim() && !body.querySelector('img');
}

/** 渲染信件，回傳可遮蔽的根節點 */
export function renderEmail(frame: HTMLElement, data: EmailData): HTMLElement {
  frame.replaceChildren();

  const mail = el('article', 'mail');
  const head = el('header', 'mail-head');
  head.append(el('h1', 'subject', data.subject || '（無主旨）'));

  const meta = el('div', 'meta');
  const who = el('div', 'who');
  const fromLine = el('div', 'from');
  fromLine.append(el('span', 'from-name', data.from.name || data.from.email));
  if (data.from.email && data.from.email !== data.from.name) {
    fromLine.append(el('span', 'email from-email', `<${data.from.email}>`));
  }
  who.append(fromLine);

  if (data.to.length) {
    const to = el('div', 'to');
    to.append(el('span', 'label', '寄給 '));
    data.to.forEach((p, i) => {
      if (i) to.append('、');
      to.append(personNode(p));
    });
    who.append(to);
  }
  meta.append(avatar(data), who, el('time', 'date', data.date));
  head.append(meta);

  const body = el('div', 'mail-body');
  body.append(sanitizeBody(data.bodyHtml));
  mail.append(head, body);

  const footer = el('footer', 'watermark', '以 Gmail Share 製作');
  frame.append(mail, footer);
  return mail;
}

/** 寄件人名字被遮蔽時，頭像的照片或第一個字也要拿掉 */
export function syncAvatar(mail: HTMLElement): void {
  const avatar = mail.querySelector('.avatar-letter, img.avatar');
  if (!avatar) return; // 頭像已經單獨遮蔽
  const hidden = !!mail.querySelector(`.from-name .${REDACT_CLASS}`);
  const content = avatarContent.get(avatar)!;
  if (avatar instanceof HTMLImageElement) avatar.src = hidden ? BLANK : content;
  else avatar.textContent = hidden ? '' : content;
  avatar.classList.toggle('avatar-hidden', hidden);
}

/** 套用設定（只改 class 與屬性，不重新渲染，所以遮蔽不會消失） */
export function applySettings(frame: HTMLElement, s: Settings): void {
  frame.dataset.theme = s.theme;
  frame.style.width = `${s.width}px`;
  frame.classList.toggle('hide-avatar', !s.showAvatar);
  frame.classList.toggle('hide-email', !s.showEmail);
  frame.classList.toggle('hide-to', !s.showTo);
  frame.classList.toggle('hide-date', !s.showDate);
  frame.classList.toggle('hide-quote', !s.showQuote);
  frame.classList.toggle('show-watermark', s.showWatermark);
}
