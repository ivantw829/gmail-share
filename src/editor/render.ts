import DOMPurify from 'dompurify';
import type { EmailData, Person } from '../shared/types';

export interface Settings {
  theme: 'card' | 'dark' | 'paper' | 'gmail';
  width: number;
  showAvatar: boolean;
  showEmail: boolean;
  showTo: boolean;
  showDate: boolean;
  showQuote: boolean;
  showWatermark: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'card',
  width: 640,
  showAvatar: true,
  showEmail: true,
  showTo: true,
  showDate: true,
  showQuote: false,
  showWatermark: false,
};

/** 各家郵件軟體的引用區塊 */
const QUOTE_SELECTORS = [
  '.gmail_quote',
  '.gmail_extra',
  '.h5',
  'blockquote[type="cite"]',
  '.moz-cite-prefix',
  '.yahoo_quoted',
  '#divRplyFwdMsg',
  '#appendonsend ~ *',
].join(',');

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function avatar(data: EmailData): HTMLElement {
  if (data.avatar) {
    const img = el('img', 'avatar');
    img.src = data.avatar;
    img.alt = '';
    return img;
  }
  const name = data.from.name || data.from.email || '?';
  const div = el('div', 'avatar avatar-letter', [...name.trim()][0]?.toUpperCase() ?? '?');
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

function sanitizeBody(html: string): DocumentFragment {
  const frag =
    DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['style', 'script', 'iframe', 'form', 'input', 'button', 'textarea', 'select', 'link', 'meta', 'base'],
    FORBID_ATTR: ['id', 'onclick', 'tabindex', 'contenteditable'],
    }) ?? document.createDocumentFragment();

  frag.querySelectorAll(QUOTE_SELECTORS).forEach((q) => q.classList.add('quoted'));

  // 載入失敗的圖片換成佔位框，避免匯出出現破圖
  frag.querySelectorAll('img[data-gms-broken], img:not([src])').forEach((img) => {
    const ph = el('span', 'img-placeholder', '圖片無法載入');
    img.replaceWith(ph);
  });

  // 連結保留外觀但不可點擊，避免反白時誤觸
  frag.querySelectorAll('a').forEach((a) => {
    a.removeAttribute('href');
    a.removeAttribute('target');
    a.classList.add('link');
  });
  return frag;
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
