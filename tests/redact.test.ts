import { beforeEach, describe, expect, it } from 'vitest';
import { Redactor, maskText } from '../src/editor/redact';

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
  it('全形字換全形空白、半形字換 en space、保留空白', () => {
    expect(maskText('台北 ab')).toBe('　　   ');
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
});
