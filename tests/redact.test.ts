import { beforeEach, describe, expect, it } from 'vitest';
import { Redactor, maskText } from '../src/editor/redact';
import { MASK } from '../src/editor/text-index';

let root: HTMLElement;
let r: Redactor;

function rangeOf(startNode: Node, startOffset: number, endNode: Node, endOffset: number): Range {
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

beforeEach(() => {
  document.body.innerHTML = `<article id="root"><h1>主旨：合約報價</h1><p id="a">聯絡電話 0912-345-678 謝謝</p><p id="b">地址：<b>台北市</b>信義區</p><img id="img" src="x.png"></article><p id="outside">外部</p>`;
  root = document.getElementById('root')!;
  r = new Redactor(root);
});

describe('maskText', () => {
  it('全形字換成「口」、半形字換成 x、保留空白', () => {
    expect(maskText('台北 ab')).toBe('口口 xx');
  });
});

describe('Redactor', () => {
  it('遮蔽單一文字節點的一部分，DOM 中不再有原文', () => {
    const t = document.getElementById('a')!.firstChild!;
    const start = t.textContent!.indexOf('0912');
    const n = r.redactRange(rangeOf(t, start, t, start + 12));
    expect(n).toBe(1);
    expect(root.textContent).not.toContain('0912-345-678');
    expect(root.querySelector('.redact')!.textContent).toHaveLength(12);
    expect(r.count).toBe(1);
  });

  it('跨段落、跨元素選取會產生多個黑條並屬於同一組', () => {
    const a = document.getElementById('a')!.firstChild!;
    const bLast = document.getElementById('b')!.lastChild!; // 「信義區」
    const n = r.redactRange(rangeOf(a, 5, bLast, 2));
    expect(n).toBe(4); // a 的後半、「地址：」、「台北市」、「信義」
    expect(root.textContent).not.toContain('台北市');
    expect(root.textContent).toContain('區');
    expect(r.count).toBe(1);
  });

  it('取消遮蔽可完整還原原文與節點結構', () => {
    const before = root.innerHTML;
    const a = document.getElementById('a')!.firstChild!;
    const bLast = document.getElementById('b')!.lastChild!;
    r.redactRange(rangeOf(a, 2, bLast, 1));
    const group = (root.querySelector('.redact') as HTMLElement).dataset.group!;
    r.unredact(group);
    expect(root.innerHTML).toBe(before);
    expect(r.count).toBe(0);
  });

  it('選取範圍包含圖片時，圖片換成黑色方塊且可還原', () => {
    const bLast = document.getElementById('b')!.lastChild!;
    r.redactRange(rangeOf(bLast, 0, root, root.childNodes.length));
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('.redact-img')).not.toBeNull();
    r.clear();
    expect(root.querySelector('#img')).not.toBeNull();
  });

  it('不會遮蔽可遮蔽區域以外的文字', () => {
    const t = document.getElementById('outside')!.firstChild!;
    expect(r.redactRange(rangeOf(t, 0, t, 2))).toBe(0);
  });

  it('前後空白留在黑條外，純空白選取不產生黑條', () => {
    const t = document.getElementById('a')!.firstChild!; // 聯絡電話 0912-345-678 謝謝
    r.redactRange(rangeOf(t, 4, t, 18));
    const span = root.querySelector('.redact')!;
    expect(span.previousSibling!.textContent!.endsWith(' ')).toBe(true);
    expect(span.textContent).toHaveLength(12);

    r.clear();
    expect(r.redactRange(rangeOf(t, 4, t, 5))).toBe(0);
  });

  it('已遮蔽的文字重複選取不會再包一層', () => {
    const t = document.getElementById('a')!.firstChild!;
    r.redactRange(rangeOf(t, 0, t, 4));
    const p = document.getElementById('a')!;
    r.redactRange(rangeOf(p, 0, p, p.childNodes.length));
    expect(root.querySelectorAll('.redact .redact')).toHaveLength(0);
    expect(r.count).toBe(2);
  });

  it('選取範圍超出信件時，只遮蔽信件內的部分', () => {
    const b = document.getElementById('b')!.lastChild!;
    const outside = document.getElementById('outside')!;
    const range = rangeOf(b, 0, outside.firstChild!, 1);
    expect(r.canRedact(range)).toBe(true);
    expect(r.redactRange(range)).toBe(2); // 「信義區」與圖片
    expect(outside.textContent).toBe('外部');

    r.clear();
    const all = document.createRange();
    all.selectNodeContents(document.body);
    r.redactRange(all);
    expect(r.index().text.replaceAll(MASK, '').trim()).toBe('');
  });
});

describe('復原與重做', () => {
  it('可以逐步回到任何狀態，包含圖片與跨段落的遮蔽', () => {
    const states = [root.innerHTML];
    const strip = (html: string) => html.replace(/ data-rid="\d+"/g, '');
    const save = () => states.push(root.innerHTML);

    const a = document.getElementById('a')!.firstChild!;
    r.redactRange(rangeOf(a, 5, document.getElementById('b')!.lastChild!, 2));
    save();
    const h1 = root.querySelector('h1')!.firstChild!;
    r.redactRange(rangeOf(h1, 3, h1, 5));
    save();
    r.redactRange(rangeOf(root, 3, root, 4)); // 圖片
    save();
    r.unredact('g1');
    save();
    r.clear();
    save();

    for (let i = states.length - 2; i >= 0; i--) {
      expect(r.undo()).toBe(true);
      expect(strip(root.innerHTML)).toBe(strip(states[i]));
    }
    expect(r.undo()).toBe(false);
    for (let i = 1; i < states.length; i++) {
      expect(r.redo()).toBe(true);
      expect(strip(root.innerHTML)).toBe(strip(states[i]));
    }
    expect(r.canRedo).toBe(false);
  });

  it('復原之後再遮蔽，重做紀錄會清空', () => {
    const a = document.getElementById('a')!.firstChild!;
    r.redactRange(rangeOf(a, 0, a, 2));
    r.undo();
    expect(r.canRedo).toBe(true);
    const h1 = root.querySelector('h1')!.firstChild!;
    r.redactRange(rangeOf(h1, 0, h1, 2));
    expect(r.canRedo).toBe(false);
  });
});

describe('遮蔽相同文字', () => {
  beforeEach(() => {
    root.innerHTML = '<h1>給王小明的報價</h1><p id="a">王小明您好</p><p><b>王小</b>明與王大明</p><p>Lin、Linux、LIN、Lin</p><p>48,000 與 148,000 與 48,000</p>';
  });
  const redactFirst = (text: string) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const i = n.textContent!.indexOf(text);
      if (i >= 0) return r.redactRange(rangeOf(n, i, n, i + text.length));
    }
  };

  it('找到其他位置（包含跨標籤的），一次遮蔽並可一步復原', () => {
    redactFirst('王小明');
    const same = r.sameAsLast();
    expect(same).toHaveLength(2);
    expect(r.redactSpans(same)).toBe(2);
    expect(root.textContent).not.toMatch(/王小|小明/);
    expect(root.textContent).toContain('王大明');
    expect(r.count).toBe(3);
    r.undo();
    expect(r.count).toBe(1);
  });

  it('英數字要整個詞相符', () => {
    redactFirst('Lin');
    expect(r.sameAsLast()).toHaveLength(2); // LIN 與 Lin，不含 Linux
    redactFirst('48,000');
    expect(r.sameAsLast()).toHaveLength(1);
  });

  it('英文不分大小寫，位置不會因為轉換而偏移', () => {
    root.innerHTML = '<p>Ming İ MING ming Mingle</p>';
    redactFirst('Ming');
    expect(r.redactSpans(r.sameAsLast())).toBe(2);
    expect(root.textContent).toBe('xxxx İ xxxx xxxx Mingle');
  });

  it('單一字或只有標點時不提示', () => {
    redactFirst('王');
    expect(r.sameAsLast()).toEqual([]);
  });

  it('同一段文字裡的多個位置都能正確遮蔽', () => {
    root.innerHTML = '<p>甲乙 丙丁 甲乙 丙丁 甲乙</p>';
    redactFirst('甲乙');
    r.redactSpans(r.sameAsLast());
    expect(root.textContent).toBe('口口 丙丁 口口 丙丁 口口');
  });
});
