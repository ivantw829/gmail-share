import { beforeEach, describe, expect, it } from 'vitest';
import { Redactor } from '../src/editor/redact';
import { isOnlyQuoted, renderEmail, syncAvatar } from '../src/editor/render';
import type { EmailData } from '../src/shared/types';

const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

const email = (bodyHtml: string): EmailData => ({
  subject: '合約報價',
  from: { name: '王小明', email: 'wang@example.com' },
  to: [{ name: '陳美玲', email: 'chen@example.com' }],
  date: '2026年12月15日',
  avatar: '',
  bodyHtml,
});

let frame: HTMLElement;
const render = (html: string) => renderEmail(frame, email(html)).querySelector<HTMLElement>('.mail-body')!;

beforeEach(() => {
  document.body.innerHTML = '<div id="frame"></div>';
  frame = document.getElementById('frame')!;
});

describe('遮蔽後不殘留原文', () => {
  it('連結的 title、data-* 與人名卡片屬性都不會留下原文', () => {
    const secret = 'https://secret.example/x';
    const mail = renderEmail(
      frame,
      email(
        `<p><a href="${secret}" title="${secret}" data-saferedirecturl="https://www.google.com/url?q=${secret}" aria-label="${secret}">${secret}</a></p>
         <p><span data-hovercard-id="boss@secret.example" name="Boss">Boss</span></p>`,
      ),
    );
    const range = document.createRange();
    range.selectNodeContents(mail);
    new Redactor(mail).redactRange(range);
    expect(mail.outerHTML).not.toContain('secret');
    expect(mail.outerHTML).not.toContain('Boss');
    expect(mail.outerHTML).not.toContain('王小明');
  });
});

describe('頭像跟著寄件人名字隱藏', () => {
  it.each([['照片', GIF], ['字母', '']])('%s', (_kind, avatar) => {
    const mail = renderEmail(frame, { ...email('<p>內文</p>'), avatar });
    const node = mail.querySelector('.avatar')!;
    const before = node.outerHTML;
    const r = new Redactor(mail);
    const range = document.createRange();
    range.selectNodeContents(mail.querySelector('.from-name')!);
    r.redactRange(range);
    syncAvatar(mail);
    expect(node.classList.contains('avatar-hidden')).toBe(true);
    expect(node.textContent).toBe('');
    expect(mail.outerHTML).not.toContain(GIF);
    r.undo();
    syncAvatar(mail);
    expect(node.outerHTML).toBe(before);
  });
});

describe('清理內文', () => {
  it('移除所有會對外連線的資源', () => {
    const body = render(`
      <div style="color: red; background-image: url(https://t.example/a.png)">a</div>
      <table background="https://t.example/b.png"><tbody><tr><td>b</td></tr></tbody></table>
      <picture><source srcset="https://t.example/c.png"><img src="https://t.example/d.png"></picture>
      <video src="https://t.example/e.mp4"></video><svg><image href="https://t.example/f.png"/></svg>`);
    expect(body.innerHTML).not.toContain('t.example');
    expect(body.querySelector('div')!.style.color).toBe('red');
    expect(body.querySelector('.img-placeholder')).not.toBeNull();
  });

  it('保留已內嵌的圖片與背景', () => {
    const body = render(`<img src="${GIF}"><div style="background-image: url('${GIF}')">x</div>`);
    expect(body.querySelector('img')!.getAttribute('src')).toBe(GIF);
    expect(body.querySelector('div')!.style.backgroundImage).toContain(GIF);
  });

  it('信件自己的 class 不會撞到編輯器的樣式名稱', () => {
    const body = render('<p class="email">內文</p><p class="redact" data-group="g1">x</p>');
    expect(body.querySelector('.email, .redact, [data-group]')).toBeNull();
  });
});

describe('引用區塊', () => {
  it('辨識 Gmail 與 Outlook 的引用', () => {
    const body = render('<p>回覆</p><div class="gmail_quote">舊信一</div><div id="m_-12divRplyFwdMsg">From</div><div>舊信二</div>');
    expect([...body.querySelectorAll('.quoted')].map((e) => e.textContent)).toEqual(['舊信一', 'From', '舊信二']);
  });

  it('轉寄信整封都是引用時可以判斷出來', () => {
    render('<br><div class="gmail_quote">轉寄內容</div>');
    expect(isOnlyQuoted(frame)).toBe(true);
    render('<p>請參考</p><div class="gmail_quote">轉寄內容</div>');
    expect(isOnlyQuoted(frame)).toBe(false);
  });
});
