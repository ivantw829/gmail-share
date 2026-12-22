/**
 * 說明網站首頁的試玩區。直接使用擴充功能的遮蔽與偵測程式，行為和編輯器一致。
 * 改過之後執行 npm run build:site，會打包成 docs/demo.js。
 */
import { detect, type Hit } from '../editor/detect';
import { BAR_SELECTOR, Redactor } from '../editor/redact';
import { TextIndex } from '../editor/text-index';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mail = $('demo-mail');
const redactBtn = $<HTMLButtonElement>('demo-redact');
const scanBtn = $<HTMLButtonElement>('demo-scan');
const undoBtn = $<HTMLButtonElement>('demo-undo');
const status = $('demo-status');

const initial = mail.innerHTML;
const HINT = status.innerHTML;
let redactor: Redactor;
let hits: Hit[] = [];

function mark(index: TextIndex | null) {
  if (!CSS.highlights) return; // 舊版瀏覽器只是沒有標示，仍可遮蔽
  if (index && hits.length) CSS.highlights.set('pii', new Highlight(...hits.flatMap((h) => index.toRanges(h))));
  else CSS.highlights.delete('pii');
}

function currentRange(): Range | null {
  const sel = getSelection();
  return sel?.rangeCount ? redactor.clamp(sel.getRangeAt(0)) : null;
}

function refresh() {
  redactBtn.disabled = !redactor.canRedact(currentRange());
  undoBtn.disabled = !redactor.canUndo;
}

/** 遮蔽狀態改變後，收起掃描結果 */
function changed(message?: string) {
  hits = [];
  mark(null);
  scanBtn.textContent = '找出個資';
  if (message) status.textContent = message;
  else status.innerHTML = HINT;
  refresh();
}

function redactSelection() {
  const range = currentRange();
  if (!range || !redactor.redactRange(range)) return;
  getSelection()?.removeAllRanges();
  changed();
}

function reset() {
  mail.innerHTML = initial;
  redactor = new Redactor(mail);
  // 先遮好一處，讓人一眼看懂效果
  const phone = detect(redactor.index().text).find((h) => h.kind === 'phone');
  if (phone) redactor.redactSpans([phone]);
  changed();
}

scanBtn.addEventListener('click', () => {
  if (hits.length) {
    const n = redactor.redactSpans(hits);
    changed(`已遮蔽 ${n} 處，點黑條可以取消。`);
    return;
  }
  const index = redactor.index();
  hits = detect(index.text);
  mark(index);
  if (hits.length) {
    scanBtn.textContent = `遮蔽這 ${hits.length} 處`;
    status.textContent = `找到 ${hits.length} 處可能的個資，已用黃色標示。`;
  } else status.textContent = '沒有找到其他符合規則的內容。';
});
redactBtn.addEventListener('mousedown', (e) => e.preventDefault());
redactBtn.addEventListener('click', redactSelection);
undoBtn.addEventListener('click', () => redactor.undo() && changed());
$('demo-reset').addEventListener('click', reset);

const unredact = (target: EventTarget | null) => {
  const bar = (target as HTMLElement).closest<HTMLElement>(BAR_SELECTOR);
  if (!bar) return false;
  redactor.unredact(bar.dataset.group!);
  changed();
  return true;
};
mail.addEventListener('click', (e) => {
  if (getSelection()?.isCollapsed !== false) unredact(e.target);
});
mail.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && unredact(e.target)) e.preventDefault();
});
document.addEventListener('keydown', (e) => {
  const isR = e.key.toLowerCase() === 'r' || (e.code === 'KeyR' && !/^[a-z]$/i.test(e.key));
  if (isR && !e.metaKey && !e.ctrlKey && !e.altKey && redactor.canRedact(currentRange())) {
    e.preventDefault();
    redactSelection();
  }
});
document.addEventListener('selectionchange', refresh);

const looks = document.querySelectorAll<HTMLButtonElement>('.demo-themes button');
looks.forEach((btn) =>
  btn.addEventListener('click', () => {
    $('demo-stage').dataset.look = btn.dataset.look;
    looks.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
  }),
);

reset();
