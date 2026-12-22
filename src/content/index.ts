import type { Message } from '../shared/types';
import { extractEmail } from './extract';
import { SEL, q, qa } from './gmail-selectors';

const THROTTLE_MS = 300;

const ICON = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm0 16H5V5h14v14ZM7 8h10v2H7V8Zm0 4h10v2H7v-2Z"/></svg>`;

function injectStyle() {
  if (document.getElementById('gms-style')) return;
  const style = document.createElement('style');
  style.id = 'gms-style';
  style.textContent = `
    .gms-btn{display:inline-flex;align-items:center;gap:4px;margin:0 6px;padding:4px 10px;
      border:1px solid #c4c7c5;border-radius:16px;background:#fff;color:#1f1f1f;
      font:500 13px/1.2 "Google Sans",Roboto,sans-serif;cursor:pointer;white-space:nowrap;vertical-align:middle}
    .gms-btn:hover{background:#f1f3f4}
    .gms-btn:focus-visible{outline:2px solid #b8322b;outline-offset:2px}
    .gms-btn[disabled]{opacity:.6;cursor:progress}
  `;
  document.head.appendChild(style);
}

function makeButton(message: HTMLElement): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'gms-btn';
  btn.title = '把這封信轉成可分享的圖片';
  btn.innerHTML = `${ICON}<span>分享成圖片</span>`;
  btn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!chrome.runtime?.id) {
      alert('Gmail Share 已更新，請重新整理 Gmail 頁面。');
      return;
    }
    const label = btn.querySelector('span')!;
    btn.disabled = true;
    label.textContent = '擷取中…';
    try {
      const data = await extractEmail(message);
      const res = await chrome.runtime.sendMessage({ type: 'openEditor', data } satisfies Message);
      if (!res?.ok) throw new Error(res?.error ?? '無法開啟編輯器');
    } catch (err) {
      alert(`Gmail Share：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      btn.disabled = false;
      label.textContent = '分享成圖片';
    }
  });
  return btn;
}

function scan() {
  for (const message of qa(document, SEL.message)) {
    if (message.querySelector('.gms-btn')) continue; // Gmail 重繪標頭後按鈕會消失，需要補回
    const area = q(message, SEL.actionArea);
    if (!area || !q(message, SEL.body)) continue; // 尚未完整載入，下次再試
    area.prepend(makeButton(message));
  }
}

/** Gmail 的頁面幾乎一直在變動，用節流而不是防抖，才不會一直往後延 */
let pending = false;
function schedule() {
  if (pending) return;
  pending = true;
  setTimeout(() => {
    pending = false;
    scan();
  }, THROTTLE_MS);
}

injectStyle();
scan();
new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
