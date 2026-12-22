import { KINDS, detect, type Hit, type Kind } from '../detect';
import { BAR_SELECTOR, Redactor } from '../redact';
import { syncAvatar } from '../render';
import type { Span, TextIndex } from '../text-index';
import { $, toast } from './dom';

/** 在預覽中標示範圍。用 CSS Custom Highlight API，不改動 DOM，也不會出現在匯出的圖片 */
function highlight(name: string, index: TextIndex | null, spans: Span[]): void {
  if (!index || !spans.length) CSS.highlights.delete(name);
  else CSS.highlights.set(name, new Highlight(...spans.flatMap((s) => index.toRanges(s))));
}

/** 選取、遮蔽、復原、相同文字與找出個資的介面 */
export function setupRedaction(frame: HTMLElement, mail: HTMLElement): void {
  const redactor = new Redactor(mail);
  const stage = $('stage');
  const floatBtn = $<HTMLButtonElement>('float-redact');
  const redactBtn = $<HTMLButtonElement>('redact-btn');
  const undoBtn = $<HTMLButtonElement>('undo-btn');
  const redoBtn = $<HTMLButtonElement>('redo-btn');
  const clearBtn = $<HTMLButtonElement>('clear-btn');
  const scanBtn = $<HTMLButtonElement>('scan-btn');

  // ---------- 選取 ----------
  const currentRange = (): Range | null => {
    const sel = getSelection();
    return sel?.rangeCount ? redactor.clamp(sel.getRangeAt(0)) : null;
  };

  function refreshSelection() {
    const range = currentRange();
    const can = redactor.canRedact(range);
    redactBtn.disabled = !can;
    floatBtn.hidden = !can;
    if (!can) return;
    const rects = range!.getClientRects();
    const last = rects[rects.length - 1] ?? range!.getBoundingClientRect();
    const area = stage.getBoundingClientRect();
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
    const left = clamp(last.right - floatBtn.offsetWidth / 2, area.left + 8, area.right - floatBtn.offsetWidth - 8);
    const top = clamp(last.bottom + 8, area.top + 8, area.bottom - floatBtn.offsetHeight - 8);
    floatBtn.style.transform = `translate(${left}px, ${top}px)`;
  }

  // ---------- 相同文字 ----------
  let same: Span[] = [];
  function showSame(spans: Span[]) {
    same = spans;
    $('same-bar').hidden = !spans.length;
    $('same-text').textContent = `信中還有 ${spans.length} 處相同文字`;
    highlight('same', redactor.index(), spans);
  }
  $('same-apply').addEventListener('click', () => {
    const n = redactor.redactSpans(same);
    changed();
    toast(`已一併遮蔽 ${n} 處`);
  });
  $('same-skip').addEventListener('click', () => showSame([]));

  // ---------- 找出個資 ----------
  let hits: Hit[] = [];
  let scanning = false;
  const skipped = new Set<Kind>();
  const chosen = () => hits.filter((h) => !skipped.has(h.kind));

  function refreshScan() {
    $('scan-box').hidden = !scanning;
    scanBtn.setAttribute('aria-expanded', String(scanning));
    if (!scanning) {
      hits = [];
      highlight('pii', null, []);
      return;
    }
    const index = redactor.index();
    hits = detect(index.text);
    const list = $('scan-list');
    list.replaceChildren(
      ...(Object.keys(KINDS) as Kind[]).flatMap((kind) => {
        const n = hits.filter((h) => h.kind === kind).length;
        if (!n) return [];
        const label = document.createElement('label');
        label.className = 'check';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = !skipped.has(kind);
        input.addEventListener('change', () => {
          if (input.checked) skipped.delete(kind);
          else skipped.add(kind);
          refreshChosen(index);
        });
        const count = document.createElement('span');
        count.className = 'count';
        count.textContent = String(n);
        label.append(input, KINDS[kind], count);
        return [label];
      }),
    );
    refreshChosen(index);
  }

  function refreshChosen(index: TextIndex) {
    const picked = chosen();
    const hidden = picked.filter((h) => index.toRanges(h).every((r) => !r.getClientRects().length)).length;
    highlight('pii', index, picked);
    const apply = $<HTMLButtonElement>('scan-apply');
    apply.hidden = !hits.length;
    apply.disabled = !picked.length;
    apply.textContent = `遮蔽勾選的 ${picked.length} 處`;
    $('scan-note').textContent = !hits.length
      ? '沒有找到符合規則的內容。規則只認得常見格式，匯出前仍請自己看過一次。'
      : `已在預覽中標示${hidden ? `（其中 ${hidden} 處在目前隱藏的內容裡）` : ''}。可能有漏掉或誤判，匯出前仍請自己看過一次。`;
  }

  scanBtn.addEventListener('click', () => {
    scanning = !scanning;
    refreshScan();
    if (scanning) $('scan-box').scrollIntoView({ block: 'end' });
  });
  $('scan-close').addEventListener('click', () => {
    scanning = false;
    refreshScan();
    scanBtn.focus();
  });
  $('scan-apply').addEventListener('click', () => {
    const n = redactor.redactSpans(chosen());
    scanning = false;
    changed();
    toast(`已遮蔽 ${n} 處，匯出前請再看一次`);
  });

  // ---------- 遮蔽與復原 ----------
  /** 遮蔽狀態改變後，更新所有相關介面 */
  function changed(nextSame: Span[] = []) {
    syncAvatar(mail);
    const n = redactor.count;
    undoBtn.disabled = !redactor.canUndo;
    redoBtn.disabled = !redactor.canRedo;
    clearBtn.disabled = n === 0;
    $('redact-count').textContent = n ? `已遮蔽 ${n} 處` : '尚未遮蔽任何內容';
    showSame(nextSame);
    refreshScan();
    refreshSelection();
  }

  function redactSelection() {
    const range = currentRange();
    if (!range || !redactor.redactRange(range)) return;
    getSelection()?.removeAllRanges();
    changed(redactor.sameAsLast());
  }
  const undo = () => redactor.undo() && changed();
  const redo = () => redactor.redo() && changed();
  const unredact = (bar: HTMLElement) => {
    redactor.unredact(bar.dataset.group!);
    changed();
  };

  for (const btn of [floatBtn, redactBtn]) {
    btn.addEventListener('mousedown', (e) => e.preventDefault()); // 按下時不要讓選取消失
    btn.addEventListener('click', redactSelection);
  }
  undoBtn.addEventListener('click', undo);
  redoBtn.addEventListener('click', redo);
  clearBtn.addEventListener('click', () => {
    redactor.clear();
    changed();
    toast('已取消所有遮蔽，可以按復原救回');
  });

  frame.addEventListener('click', (e) => {
    if (getSelection()?.isCollapsed === false) return; // 正在拖曳選取
    const target = e.target as HTMLElement;
    const bar = target.closest<HTMLElement>(BAR_SELECTOR);
    if (bar) unredact(bar);
    else if (target instanceof HTMLImageElement) {
      const range = document.createRange();
      range.selectNode(target);
      getSelection()?.removeAllRanges();
      getSelection()?.addRange(range);
    }
  });

  document.addEventListener('keydown', (e) => {
    // 注音等輸入法下 key 不是英文字母，改看實體按鍵
    const key = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : e.code.replace(/^Key/, '').toLowerCase();
    const mod = e.metaKey || e.ctrlKey;
    const bar = (e.target as HTMLElement).closest?.<HTMLElement>(BAR_SELECTOR);
    if (bar && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      unredact(bar);
      stage.focus({ preventScroll: true });
    } else if (mod && !e.altKey && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (((key === 'r' && !mod && !e.altKey) || (key === 'x' && mod && e.shiftKey)) && redactor.canRedact(currentRange())) {
      e.preventDefault();
      redactSelection();
    }
  });

  let queued = false;
  const queueRefresh = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      refreshSelection();
    });
  };
  document.addEventListener('selectionchange', queueRefresh);
  stage.addEventListener('scroll', queueRefresh, { passive: true });
  window.addEventListener('resize', queueRefresh);

  scanBtn.disabled = false;
  changed();
}
