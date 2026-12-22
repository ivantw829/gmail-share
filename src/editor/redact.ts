/**
 * 遮蔽邏輯：把選取範圍內的文字包成黑條。
 *
 * 安全設計：黑條 span 內的文字會被替換成寬度相近的佔位字元，原文只存在
 * 記憶體的 Map 裡（取消遮蔽時還原），因此匯出時 DOM 中根本沒有原文，
 * 不會因為透明度、字型 fallback 或複製文字而外洩。圖片則整張換成黑色方塊。
 */
import { REDACT_CLASS, REDACT_IMG_CLASS, SKIP_ATTR, TextIndex, findSame, type Span } from './text-index';

export const BAR_SELECTOR = `.${REDACT_CLASS}, .${REDACT_IMG_CLASS}`;

/**
 * 把原文換成寬度相近的佔位字元（黑底黑字，看不見）。
 * 不用全形空白等空白字元，因為行尾的空白會「懸掛」到容器外，讓黑條超出版面。
 */
export function maskText(text: string): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (ch === '\n' || ch === '\t' || ch === ' ') out += ' ';
    else if (cp >= 0x2e80 || (cp >= 0x1100 && cp <= 0x115f)) out += '口'; // 全形字：漢字之間可自然換行
    else out += 'x'; // 半形字
  }
  return out;
}

type Original = { kind: 'text'; text: string } | { kind: 'img'; node: HTMLImageElement };

interface Target {
  node: Text | HTMLImageElement;
  start: number;
  end: number;
}

/** 某一時間點的遮蔽狀態，以邏輯位置記錄 */
type Snapshot = (Span & { group: string })[];

export class Redactor {
  private originals = new Map<string, Original>();
  private seq = 0;
  private rid = 0;
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  private root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  /** 目前有幾組遮蔽 */
  get count(): number {
    return new Set(this.bars().map((el) => el.dataset.group)).size;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** 把選取範圍裁切到信件內。三擊段落或全選時，瀏覽器給的範圍常會超出信件 */
  clamp(range: Range | null): Range | null {
    if (!range || range.collapsed || !range.intersectsNode(this.root)) return null;
    const out = range.cloneRange();
    const limit = document.createRange();
    limit.selectNodeContents(this.root);
    if (out.compareBoundaryPoints(Range.START_TO_START, limit) < 0) out.setStart(this.root, 0);
    if (out.compareBoundaryPoints(Range.END_TO_END, limit) > 0) out.setEnd(this.root, this.root.childNodes.length);
    return out.collapsed ? null : out;
  }

  /** 範圍內是否有可以遮蔽的內容 */
  canRedact(range: Range | null): boolean {
    const r = this.clamp(range);
    return !!r && this.collectTargets(r).length > 0;
  }

  /** 遮蔽一個選取範圍（算一組），回傳建立的黑條數量 */
  redactRange(range: Range): number {
    const r = this.clamp(range);
    const targets = r ? this.collectTargets(r) : [];
    if (!targets.length) return 0;
    this.remember();
    this.apply(targets, this.nextGroup());
    return targets.length;
  }

  /** 一次遮蔽多個邏輯位置，各自成一組，但只算一個復原步驟。回傳遮蔽的組數 */
  redactSpans(spans: Span[]): number {
    const index = this.index();
    const jobs = spans.map((s) => this.targetsIn(index, s)).filter((t) => t.length);
    if (!jobs.length) return 0;
    this.remember();
    // 由後往前處理：切割文字節點時，原節點會保留前半段，前面的位置才不會跑掉
    for (const targets of jobs.reverse()) this.apply(targets, this.nextGroup());
    return jobs.length;
  }

  /** 取消某一組遮蔽（點任一黑條即可取消整組） */
  unredact(group: string): void {
    const bars = this.bars().filter((el) => el.dataset.group === group);
    if (!bars.length) return;
    this.remember();
    this.restoreBars(bars);
  }

  clear(): void {
    const bars = this.bars();
    if (!bars.length) return;
    this.remember();
    this.restoreBars(bars);
  }

  undo(): boolean {
    return this.travel(this.undoStack, this.redoStack);
  }

  redo(): boolean {
    return this.travel(this.redoStack, this.undoStack);
  }

  index(): TextIndex {
    return new TextIndex(this.root, (el) => {
      const orig = this.originals.get(el.dataset.rid!);
      return orig?.kind === 'text' ? orig.text.length : 0;
    });
  }

  /** 最近一次遮蔽的文字，在信中還沒遮蔽的其他位置 */
  sameAsLast(): Span[] {
    const bars = this.bars().filter((el) => el.dataset.group === `g${this.seq}`);
    const parts = bars.map((el) => this.originals.get(el.dataset.rid!));
    if (!parts.length || parts.some((p) => p?.kind !== 'text')) return [];
    const text = parts.map((p) => (p as { text: string }).text).join('').replace(/\s/g, ' ');
    return findSame(this.index().text, text);
  }

  private nextGroup(): string {
    return `g${++this.seq}`;
  }

  private bars(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>(BAR_SELECTOR)];
  }

  // ---------- 復原 ----------

  private snapshot(): Snapshot {
    return this.index().segments.flatMap((s) => {
      const group = s.kind === 'text' ? undefined : s.el.dataset.group;
      return group ? [{ start: s.start, end: s.end, group }] : [];
    });
  }

  private remember(): void {
    this.undoStack.push(this.snapshot());
    this.redoStack = [];
  }

  private travel(from: Snapshot[], to: Snapshot[]): boolean {
    const target = from.pop();
    if (!target) return false;
    to.push(this.snapshot());
    this.restoreBars(this.bars());
    const index = this.index();
    for (const span of [...target].reverse()) this.apply(this.targetsIn(index, span), span.group);
    return true;
  }

  private restoreBars(bars: HTMLElement[]): void {
    const parents = new Set<Node>();
    for (const el of bars) {
      const orig = this.originals.get(el.dataset.rid!);
      if (!orig) continue;
      if (el.parentNode) parents.add(el.parentNode);
      el.replaceWith(orig.kind === 'text' ? document.createTextNode(orig.text) : orig.node);
      this.originals.delete(el.dataset.rid!);
    }
    parents.forEach((p) => p.normalize());
  }

  // ---------- 找出要遮蔽的節點 ----------

  private targetsIn(index: TextIndex, span: Span): Target[] {
    const images = index.segments.flatMap((s) =>
      s.kind === 'img' && s.start < span.end && s.end > span.start && s.el instanceof HTMLImageElement
        ? [{ node: s.el, start: 0, end: 0 }]
        : [],
    );
    return [...index.textParts(span).filter((p) => p.node.data.slice(p.start, p.end).trim()), ...images];
  }

  /** 找出選取範圍內所有要遮蔽的文字片段與圖片 */
  private collectTargets(range: Range): Target[] {
    const container = range.commonAncestorContainer;
    const out: Target[] = [];

    const consider = (node: Node) => {
      if (!range.intersectsNode(node)) return;
      const parent = node instanceof HTMLElement ? node : node.parentElement;
      if (parent?.closest(`${BAR_SELECTOR}, [${SKIP_ATTR}]`)) return;
      if (node instanceof Text) {
        const start = node === range.startContainer ? range.startOffset : 0;
        const end = node === range.endContainer ? range.endOffset : node.length;
        if (end <= start) return;
        if (!node.data.slice(start, end).trim()) return; // 段落間的純空白不畫黑條
        out.push({ node, start, end });
      } else if (node instanceof HTMLImageElement) {
        out.push({ node, start: 0, end: 0 });
      }
    };

    if (container instanceof Text) {
      consider(container);
      return out;
    }
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) =>
        n.nodeType === Node.TEXT_NODE || (n as Element).tagName === 'IMG'
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP,
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) consider(n);
    return out;
  }

  // ---------- 換成黑條 ----------

  private apply(targets: Target[], group: string): void {
    for (const t of targets) {
      if (t.node instanceof Text) this.wrapText(t.node, t.start, t.end, group);
      else this.wrapImage(t.node, group);
    }
  }

  private makeBar(cls: string, group: string, label: string): HTMLSpanElement {
    const bar = document.createElement('span');
    bar.className = cls;
    bar.dataset.rid = String(++this.rid);
    bar.dataset.group = group;
    bar.tabIndex = 0;
    bar.setAttribute('role', 'button');
    bar.setAttribute('aria-label', label);
    return bar;
  }

  private wrapText(node: Text, start: number, end: number, group: string): void {
    let target = node;
    if (end < target.length) target.splitText(end);
    if (start > 0) target = target.splitText(start);

    // 前後的空白留在黑條外，讓黑條邊緣貼齊文字
    const text = target.data;
    const lead = text.length - text.trimStart().length;
    const trail = text.length - text.trimEnd().length;
    if (trail) target.splitText(text.length - trail);
    if (lead) target = target.splitText(lead);

    const bar = this.makeBar(REDACT_CLASS, group, '已遮蔽的文字，按下可取消');
    bar.textContent = maskText(target.data);
    this.originals.set(bar.dataset.rid!, { kind: 'text', text: target.data });
    target.replaceWith(bar);
  }

  private wrapImage(img: HTMLImageElement, group: string): void {
    const bar = this.makeBar(REDACT_IMG_CLASS, group, '已遮蔽的圖片，按下可取消');
    if (img.classList.contains('avatar')) {
      bar.classList.add('avatar'); // 頭像的大小由主題決定
    } else {
      // 圖片在隱藏的引用區塊裡時量不到大小，改用圖片本身的尺寸
      const rect = img.getBoundingClientRect();
      const width = Math.max(rect.width || Number(img.getAttribute('width')) || img.naturalWidth, 24);
      const height = Math.max(rect.height || Number(img.getAttribute('height')) || img.naturalHeight, 16);
      bar.style.width = `${width}px`;
      bar.style.aspectRatio = `${width} / ${height}`;
    }
    this.originals.set(bar.dataset.rid!, { kind: 'img', node: img });
    img.replaceWith(bar);
  }
}
