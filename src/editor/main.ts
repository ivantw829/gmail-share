import './styles/ui.css';
import './styles/base.css';
import './themes/dark.css';
import './themes/paper.css';
import './themes/gmail.css';

import type { EmailData } from '../shared/types';
import { copyPng, downloadPng, renderPng } from './export';
import { Redactor } from './redact';
import { REDACT_CLASS } from './text-index';
import { DEFAULT_SETTINGS, applySettings, renderEmail, type Settings } from './render';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const frame = $('frame');
const stage = $('stage');
const floatBtn = $<HTMLButtonElement>('float-redact');
const redactBtn = $<HTMLButtonElement>('redact-btn');
const clearBtn = $<HTMLButtonElement>('clear-btn');
const downloadBtn = $<HTMLButtonElement>('download-btn');
const copyBtn = $<HTMLButtonElement>('copy-btn');
const countText = $('redact-count');
const toastEl = $('toast');

let toastTimer: number | undefined;
function toast(msg: string, isError = false) {
  toastEl.textContent = msg;
  toastEl.classList.toggle('error', isError);
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2600);
}

// ---------- 設定 ----------
// v2：移除卡片主題、寬度改為 640／820／1000，舊設定不沿用
const SETTINGS_KEY = 'settings-v2';
const THEMES: Settings['theme'][] = ['paper', 'dark', 'gmail'];
const WIDTHS = [640, 820, 1000];
let settings: Settings = { ...DEFAULT_SETTINGS };

async function loadSettings() {
  const saved = (await chrome.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY] as Partial<Settings> | undefined;
  settings = { ...DEFAULT_SETTINGS, ...saved };
  if (!THEMES.includes(settings.theme)) settings.theme = DEFAULT_SETTINGS.theme;
  if (!WIDTHS.includes(settings.width)) settings.width = DEFAULT_SETTINGS.width;
}

function syncControls() {
  document.querySelectorAll<HTMLButtonElement>('#themes button').forEach((b) =>
    b.setAttribute('aria-checked', String(b.dataset.theme === settings.theme)),
  );
  document.querySelectorAll<HTMLButtonElement>('#widths button').forEach((b) =>
    b.setAttribute('aria-checked', String(Number(b.dataset.width) === settings.width)),
  );
  document.querySelectorAll<HTMLInputElement>('input[data-opt]').forEach((i) => {
    i.checked = Boolean(settings[i.dataset.opt as keyof Settings]);
  });
}

function update(patch: Partial<Settings>) {
  settings = { ...settings, ...patch };
  applySettings(frame, settings);
  syncControls();
  chrome.storage.local.set({ [SETTINGS_KEY]: settings });
}

$('themes').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-theme]');
  if (b) update({ theme: b.dataset.theme as Settings['theme'] });
});
$('widths').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-width]');
  if (b) update({ width: Number(b.dataset.width) });
});
document.querySelectorAll<HTMLInputElement>('input[data-opt]').forEach((i) =>
  i.addEventListener('change', () => update({ [i.dataset.opt!]: i.checked } as Partial<Settings>)),
);

// ---------- 遮蔽 ----------
let redactor: Redactor | null = null;

function currentRange(): Range | null {
  const sel = getSelection();
  return sel && sel.rangeCount ? sel.getRangeAt(0) : null;
}

function refreshRedactUi() {
  const range = currentRange();
  const can = !!redactor?.canRedact(range);
  redactBtn.disabled = !can;
  if (can) {
    const rects = range!.getClientRects();
    const last = rects[rects.length - 1] ?? range!.getBoundingClientRect();
    floatBtn.hidden = false;
    const top = Math.max(8, last.bottom + 8);
    const left = Math.min(window.innerWidth - floatBtn.offsetWidth - 8, last.right - floatBtn.offsetWidth / 2);
    floatBtn.style.transform = `translate(${Math.max(8, left)}px, ${top}px)`;
  } else {
    floatBtn.hidden = true;
  }
  const n = redactor?.count ?? 0;
  clearBtn.disabled = n === 0;
  countText.textContent = n ? `已遮蔽 ${n} 處` : '尚未遮蔽任何內容';
}

function redactSelection() {
  const range = currentRange();
  if (!redactor?.canRedact(range)) return;
  const made = redactor.redactRange(range!);
  getSelection()?.removeAllRanges();
  if (!made) toast('選取的範圍沒有可遮蔽的內容');
  refreshRedactUi();
}

document.addEventListener('selectionchange', () => requestAnimationFrame(refreshRedactUi));
stage.addEventListener('scroll', refreshRedactUi, { passive: true });
window.addEventListener('resize', refreshRedactUi);

// 按下浮動按鈕時不要讓選取消失
floatBtn.addEventListener('mousedown', (e) => e.preventDefault());
floatBtn.addEventListener('click', redactSelection);
redactBtn.addEventListener('mousedown', (e) => e.preventDefault());
redactBtn.addEventListener('click', redactSelection);
clearBtn.addEventListener('click', () => {
  redactor?.clear();
  refreshRedactUi();
  toast('已取消所有遮蔽');
});

document.addEventListener('keydown', (e) => {
  if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
  const plainR = e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey;
  const combo = e.key.toLowerCase() === 'x' && e.shiftKey && (e.metaKey || e.ctrlKey);
  if ((plainR || combo) && redactor?.canRedact(currentRange())) {
    e.preventDefault();
    redactSelection();
  }
});

frame.addEventListener('click', (e) => {
  const bar = (e.target as HTMLElement).closest<HTMLElement>(`.${REDACT_CLASS}, .redact-img`);
  if (bar && redactor && getSelection()?.isCollapsed !== false) {
    redactor.unredact(bar.dataset.group!);
    refreshRedactUi();
  }
});

// ---------- 匯出 ----------
let data: EmailData | null = null;

function baseName(): string {
  const subjectRedacted = !!frame.querySelector(`.subject .${REDACT_CLASS}`);
  return subjectRedacted || !data?.subject ? 'gmail-share' : data.subject;
}

async function withBusy(btn: HTMLButtonElement, label: string, fn: () => Promise<void>) {
  const old = btn.textContent;
  btn.disabled = true;
  btn.textContent = label;
  getSelection()?.removeAllRanges();
  try {
    await fn();
  } catch (err) {
    console.error(err);
    toast(`失敗：${err instanceof Error ? err.message : String(err)}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = old;
  }
}

downloadBtn.addEventListener('click', () =>
  withBusy(downloadBtn, '產生中…', async () => {
    await downloadPng(await renderPng(frame), baseName());
    toast('已開始下載 PNG');
  }),
);
copyBtn.addEventListener('click', () =>
  withBusy(copyBtn, '產生中…', async () => {
    await copyPng(renderPng(frame));
    toast('圖片已複製到剪貼簿');
  }),
);

// ---------- 啟動 ----------
async function init() {
  await loadSettings();
  applySettings(frame, settings);
  syncControls();

  const key = new URLSearchParams(location.search).get('key');
  data = key ? ((await chrome.storage.session.get(key))[key] as EmailData | undefined) ?? null : null;
  if (!data) {
    frame.innerHTML = '<p class="loading">找不到信件資料。請回到 Gmail，在信件上按「分享成圖片」重新開啟。</p>';
    return;
  }
  document.title = `${data.subject || '信件'}｜Gmail Share`;
  const mail = renderEmail(frame, data);
  redactor = new Redactor(mail);
  downloadBtn.disabled = false;
  copyBtn.disabled = false;
  refreshRedactUi();
}

init().catch((err) => {
  console.error(err);
  frame.textContent = `載入失敗：${err}`;
});
