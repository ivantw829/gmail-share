/**
 * 遮蔽邏輯：把選取範圍內的文字包成黑條。
 *
 * 安全設計：黑條 span 內的文字會被替換成寬度相近的佔位字元，原文只存在
 * 記憶體的 Map 裡（取消遮蔽時還原），因此匯出時 DOM 中根本沒有原文，
 * 不會因為透明度、字型 fallback 或複製文字而外洩。圖片則整張換成黑色方塊。
 */

export const REDACT_CLASS = 'redact';
const IMG_CLASS = 'redact-img';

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

export class Redactor {
  private originals = new Map<string, Original>();
  private seq = 0;

  constructor(private root: HTMLElement) {}

  /** 目前有幾組遮蔽 */
  get count(): number {
    return new Set([...this.root.querySelectorAll<HTMLElement>(`[data-group]`)].map((el) => el.dataset.group)).size;
  }

  /** 範圍是否位於可遮蔽區域內 */
  canRedact(range: Range | null): range is Range {
    return !!range && !range.collapsed && this.root.contains(range.commonAncestorContainer);
  }

  /** 遮蔽一個選取範圍，回傳建立的黑條數量 */
  redactRange(range: Range): number {
    if (!this.canRedact(range)) return 0;
    const targets = this.collectTargets(range);
    if (!targets.length) return 0;

    const group = `g${++this.seq}`;
    let made = 0;
    for (const t of targets) {
      const id = `${group}-${made}`;
      if (t.node instanceof Text) {
        const span = this.wrapText(t.node, t.start, t.end, id, group);
        if (span) made++;
      } else {
        this.wrapImage(t.node, id, group);
        made++;
      }
    }
    return made;
  }

  /** 取消某一組遮蔽（點任一黑條即可取消整組） */
  unredact(group: string): void {
    const parents = new Set<Node>();
    for (const el of this.root.querySelectorAll<HTMLElement>(`[data-group="${group}"]`)) {
      const orig = this.originals.get(el.dataset.rid!);
      if (!orig) continue;
      const restored = orig.kind === 'text' ? document.createTextNode(orig.text) : orig.node;
      if (el.parentNode) parents.add(el.parentNode);
      el.replaceWith(restored);
      this.originals.delete(el.dataset.rid!);
    }
    parents.forEach((p) => p.normalize());
  }

  clear(): void {
    const groups = new Set([...this.root.querySelectorAll<HTMLElement>('[data-group]')].map((el) => el.dataset.group!));
    groups.forEach((g) => this.unredact(g));
  }

  /** 找出範圍內所有要遮蔽的文字片段與圖片 */
  private collectTargets(range: Range): Target[] {
    const container = range.commonAncestorContainer;
    const out: Target[] = [];

    const consider = (node: Node) => {
      if (!range.intersectsNode(node)) return;
      if ((node.parentElement ?? (node as Element)).closest(`.${REDACT_CLASS}, .${IMG_CLASS}`)) return;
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

  private wrapText(node: Text, start: number, end: number, id: string, group: string): HTMLSpanElement | null {
    let target = node;
    if (end < target.length) target.splitText(end);
    if (start > 0) target = target.splitText(start);

    // 前後的空白留在黑條外，讓黑條邊緣貼齊文字
    const text = target.data;
    const lead = text.length - text.trimStart().length;
    const trail = text.length - text.trimEnd().length;
    if (trail) target.splitText(text.length - trail);
    if (lead) target = target.splitText(lead);

    const span = document.createElement('span');
    span.className = REDACT_CLASS;
    span.dataset.rid = id;
    span.dataset.group = group;
    span.setAttribute('aria-label', '已遮蔽');
    span.textContent = maskText(target.data);
    this.originals.set(id, { kind: 'text', text: target.data });
    target.replaceWith(span);
    return span;
  }

  private wrapImage(img: HTMLImageElement, id: string, group: string): void {
    const rect = img.getBoundingClientRect();
    const box = document.createElement('span');
    box.className = IMG_CLASS;
    box.dataset.rid = id;
    box.dataset.group = group;
    box.setAttribute('aria-label', '已遮蔽的圖片');
    box.style.width = `${Math.max(rect.width, 24)}px`;
    box.style.height = `${Math.max(rect.height, 16)}px`;
    this.originals.set(id, { kind: 'img', node: img });
    img.replaceWith(box);
  }
}
