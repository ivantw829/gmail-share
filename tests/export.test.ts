import { describe, expect, it } from 'vitest';
import { pageFilenames, safeFilename } from '../src/editor/export';
import { planPages, type Box } from '../src/editor/pages';

/** 每行 20 px、行距 10 px */
const lines = (total: number): Box[] =>
  Array.from({ length: Math.floor(total / 30) }, (_, i) => ({ top: i * 30 + 5, bottom: i * 30 + 25 }));

describe('planPages', () => {
  it('放得下就只有一頁', () => {
    expect(planPages(800, 1000, lines(800))).toEqual([{ top: 0, height: 800 }]);
  });

  it('每頁相連、不超過上限，也不切過任何一行', () => {
    const boxes = lines(5000);
    const pages = planPages(5000, 1000, boxes);
    expect(pages.length).toBeGreaterThan(4);
    let y = 0;
    for (const p of pages) {
      expect(p.top).toBe(y);
      expect(p.height).toBeLessThanOrEqual(1000);
      y += p.height;
      expect(boxes.some((b) => b.top < y && b.bottom > y)).toBe(false);
    }
    expect(y).toBe(5000);
  });

  it('並排的內容高度不同時，會一起避開', () => {
    const [first] = planPages(1500, 1000, [{ top: 980, bottom: 1010 }, { top: 960, bottom: 985 }, { top: 100, bottom: 900 }]);
    expect(first.height).toBeGreaterThanOrEqual(900);
    expect(first.height).toBeLessThanOrEqual(960);
  });

  it('單一內容太高時直接切開，不會卡住', () => {
    expect(planPages(2500, 1000, [{ top: 10, bottom: 2490 }]).map((p) => p.height)).toEqual([1000, 1000, 500]);
  });
});

describe('檔名', () => {
  it('移除不合法的字元', () => {
    expect(safeFilename('Re: 報價/合約 "A"?')).toBe('Re_ 報價_合約 _A__');
    expect(safeFilename('...')).toBe('gmail-share');
    expect(safeFilename('')).toBe('gmail-share');
  });
  it('截斷時不會切壞表情符號', () => {
    expect(safeFilename('😀'.repeat(100))).toBe('😀'.repeat(80));
  });
  it('多頁時加上頁碼', () => {
    expect(pageFilenames('信', 1, 't')).toEqual(['信_t.png']);
    expect(pageFilenames('信', 2, 't')).toEqual(['信_t_1.png', '信_t_2.png']);
    expect(pageFilenames('信', 10, 't')[0]).toBe('信_t_01.png');
  });
});
