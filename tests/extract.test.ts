import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fitWidth, isAllowedImageUrl } from '../src/background/images';
import { extractEmail } from '../src/content/extract';

const PNG = 'data:image/png;base64,AAAA';
const sendMessage = vi.fn(async (msg: { url: string }) =>
  msg.url.includes('broken') ? { ok: false } : { ok: true, dataUrl: PNG },
);

beforeEach(() => {
  sendMessage.mockClear();
  vi.stubGlobal('chrome', { runtime: { sendMessage } });
  document.body.innerHTML = `
    <h2 class="hP">合約報價</h2>
    <div class="adn">
      <img class="ajn" src="https://lh3.googleusercontent.com/me">
      <span class="gD" email="wang@example.com" name="王小明">王小明</span>
      <span class="hb"><span class="g2" email="chen@example.com" name="陳美玲">我</span></span>
      <span class="g3" title="2026年12月15日 下午2:30">12月15日</span>
      <div class="a3s"><p>內文</p><div class="yj6qo">…</div>
        <img id="a" src="https://ci3.googleusercontent.com/a" srcset="https://ci3.googleusercontent.com/a2 2x">
        <img id="b" src="https://ci3.googleusercontent.com/a">
        <img id="c" src="https://ci3.googleusercontent.com/broken">
        <div id="d" style="color:red;background:url(https://ci3.googleusercontent.com/bg)">x</div>
        <div id="e" background="https://ci3.googleusercontent.com/broken">y</div>
      </div>
    </div>`;
});
afterEach(() => vi.unstubAllGlobals());

describe('extractEmail', () => {
  it('擷取信件欄位，並移除展開鈕', async () => {
    const data = await extractEmail(document.querySelector('.adn')!);
    expect(data).toMatchObject({
      subject: '合約報價',
      from: { name: '王小明', email: 'wang@example.com' },
      to: [{ name: '陳美玲', email: 'chen@example.com' }],
      date: '2026年12月15日 下午2:30',
      avatar: PNG,
    });
    expect(data.bodyHtml).not.toContain('…');
  });

  it('圖片與背景都換成 data URL，同一網址只抓一次，抓不到就移除', async () => {
    const { bodyHtml } = await extractEmail(document.querySelector('.adn')!);
    expect(bodyHtml).not.toContain('googleusercontent');
    expect(bodyHtml.split(PNG)).toHaveLength(4); // 兩張圖加一個背景
    const urls = sendMessage.mock.calls.map(([m]) => m.url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('不會改動 Gmail 頁面上的原始信件', async () => {
    const before = document.body.innerHTML;
    await extractEmail(document.querySelector('.adn')!);
    expect(document.body.innerHTML).toBe(before);
  });
});

describe('背景圖片處理', () => {
  it('只允許 Gmail 用到的圖片網域', () => {
    expect(isAllowedImageUrl('https://ci3.googleusercontent.com/x')).toBe(true);
    expect(isAllowedImageUrl('https://mail.google.com/mail/u/0?view=fimg')).toBe(true);
    expect(isAllowedImageUrl('https://accounts.google.com/x')).toBe(false);
    expect(isAllowedImageUrl('https://googleusercontent.com.evil.example/x')).toBe(false);
    expect(isAllowedImageUrl('http://ci3.googleusercontent.com/x')).toBe(false);
    expect(isAllowedImageUrl('')).toBe(false);
  });

  it('只縮小過寬的圖片', () => {
    expect(fitWidth(1200, 800)).toEqual({ width: 1200, height: 800 });
    expect(fitWidth(4000, 3000)).toEqual({ width: 2000, height: 1500 });
  });
});
