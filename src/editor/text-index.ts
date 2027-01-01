/**
 * 把信件轉成一份「邏輯文字」與位置對照表。
 *
 * 已遮蔽的部分以原始長度的 MASK 字元計入，所以不論遮蔽了哪些地方，同一段內容的位置都不變。
 * 復原、尋找相同文字與找出個資都靠這份位置定位，不需要保存會失效的 DOM 節點。
 */

export const REDACT_CLASS = 'redact';
export const REDACT_IMG_CLASS = 'redact-img';
/** 不參與選取與遮蔽的元素（例如由名字產生的頭像字母） */
export const SKIP_ATTR = 'data-noredact';

/** 代表已遮蔽文字或圖片的字元，任何比對規則都不會符合 */
export const MASK = '\u{FFFC}';

export interface Span {
  start: number;
  end: number;
}

export type Segment = Span &
  ({ kind: 'text'; node: Text } | { kind: 'masked'; el: HTMLElement } | { kind: 'img'; el: HTMLElement });

const BLOCK = new Set(
  `ADDRESS ARTICLE ASIDE BLOCKQUOTE CAPTION CENTER DD DETAILS DIV DL DT FIGCAPTION FIGURE FOOTER H1 H2 H3 H4 H5 H6
   HEADER HR LI MAIN NAV OL P PRE SECTION TABLE TBODY TD TFOOT TH THEAD TIME TR UL`.split(/\s+/),
);

export class TextIndex {
  /** 比對用文字：空白統一成半形空格，段落之間以換行隔開，已遮蔽處為 MASK */
  text = '';
  segments: Segment[] = [];

  constructor(root: HTMLElement, originalLength: (el: HTMLElement) => number) {
    const walk = (node: Node) => {
      if (node instanceof Text) {
        this.add({ kind: 'text', node }, node.data.replace(/\s/g, ' '));
        return;
      }
      if (!(node instanceof HTMLElement) || node.hasAttribute(SKIP_ATTR)) return;
      if (node.classList.contains(REDACT_CLASS)) {
        this.add({ kind: 'masked', el: node }, MASK.repeat(originalLength(node)));
        return;
      }
      if (node.classList.contains(REDACT_IMG_CLASS) || node.tagName === 'IMG') {
        this.add({ kind: 'img', el: node }, MASK);
        return;
      }
      const block = BLOCK.has(node.tagName) || node.tagName === 'BR';
      if (block) this.text += '\n';
      node.childNodes.forEach(walk);
      if (block) this.text += '\n';
    };
    walk(root);
  }

  private add(seg: { kind: 'text'; node: Text } | { kind: 'masked' | 'img'; el: HTMLElement }, text: string) {
    const start = this.text.length;
    this.text += text;
    this.segments.push({ ...seg, start, end: this.text.length } as Segment);
  }

  /** 與範圍重疊、尚未遮蔽的文字節點 */
  textParts({ start, end }: Span): { node: Text; start: number; end: number }[] {
    return this.segments.flatMap((s) =>
      s.kind === 'text' && s.start < end && s.end > start
        ? [{ node: s.node, start: Math.max(0, start - s.start), end: Math.min(s.end, end) - s.start }]
        : [],
    );
  }

  /** 轉成 DOM Range，供預覽標示使用 */
  toRanges(span: Span): Range[] {
    return this.textParts(span).map((p) => {
      const r = document.createRange();
      r.setStart(p.node, p.start);
      r.setEnd(p.node, p.end);
      return r;
    });
  }
}

/** 轉成小寫，但長度不變（少數字母的小寫會變長，保留原樣），位置才對得上 */
function foldCase(s: string): string {
  return s.replace(/\p{Lu}/gu, (ch) => {
    const lower = ch.toLowerCase();
    return lower.length === ch.length ? lower : ch;
  });
}

/** 找出文字中所有相同的片段，不分大小寫。英數字要整個詞相符，避免「Lin」選到「Linux」、「48,000」選到「148,000」 */
export function findSame(text: string, needle: string): Span[] {
  const target = foldCase(needle.trim());
  const haystack = foldCase(text);
  const ascii = !/[^ -~]/.test(target);
  if (target.length < (ascii ? 3 : 2) || target.includes(MASK) || !/[\p{L}\p{N}]/u.test(target)) return [];

  const word = /[A-Za-z0-9]/;
  const first = target[0];
  const last = target.at(-1)!;
  const out: Span[] = [];
  for (let i = haystack.indexOf(target); i !== -1; i = haystack.indexOf(target, i + target.length)) {
    const end = i + target.length;
    const before = text.slice(Math.max(0, i - 2), i);
    const after = text.slice(end, end + 2);
    const joined =
      (word.test(first) && word.test(before.at(-1) ?? '')) ||
      (word.test(last) && word.test(after[0] ?? '')) ||
      (/\d/.test(first) && /\d[.,]$/.test(before)) ||
      (/\d/.test(last) && /^[.,]\d/.test(after));
    if (!joined) out.push({ start: i, end });
  }
  return out;
}
