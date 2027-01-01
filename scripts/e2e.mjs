// 端對端測試：載入 dist/，在假的 Gmail 頁面上走完整個流程。
//   npm run test:e2e
// 不會登入任何帳號，也不會連到真正的 Gmail，所有網路請求都由測試環境攔截並回應。
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { start } from './lib/extension.mjs';
import { testBody } from './lib/gmail-fixture.mjs';

let passed = 0;
async function step(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

const { chrome, gmail, outside, setBody, openEditor } = await start(testBody);
const { downloads } = chrome;

try {
  console.log('端對端測試');
  await step('按鈕被 Gmail 重繪掉之後會補回來，而且只有一顆', async () => {
    await gmail.eval("document.querySelector('.gms-btn').remove()");
    await gmail.waitFor("document.querySelector('.gms-btn')");
    assert.equal(await gmail.eval("document.querySelectorAll('.gms-btn').length"), 1);
  });

  const editor = await openEditor();

  await step('擷取主旨、寄件人、收件人與內文', async () => {
    const text = await editor.eval("document.querySelector('.mail').innerText");
    for (const s of ['關於 2027 年度合作方案', '王小明', 'ming.wang@example.com', '陳美玲', '2026年12月15日', '美玲您好']) assert.ok(text.includes(s), s);
    assert.ok(!text.includes('舊信內容'), '引用預設隱藏');
  });

  await step('圖片與背景都已內嵌，過寬的圖片縮到 2000 px，抓不到的顯示佔位框', async () => {
    await editor.waitFor("[...document.querySelectorAll('.mail img')].every((i) => i.complete)");
    const r = await editor.eval(`({
      src: [...document.querySelectorAll('.mail img')].map((i) => i.src.slice(0, 11)),
      big: document.querySelector('.mail-body img').naturalWidth,
      bg: [...document.querySelectorAll('.mail-body div')].some((d) => d.style.backgroundImage.startsWith('url("data:image/')),
      broken: document.querySelectorAll('.img-placeholder').length })`);
    assert.deepEqual(r, { src: ['data:image/', 'data:image/'], big: 2000, bg: true, broken: 1 });
  });

  await step('編輯器不能對外連線（由 CSP 強制）', async () => {
    const tryFetch = (url) => editor.eval(`fetch('${url}').then(() => 'ok', () => 'blocked')`);
    assert.equal(await tryFetch('https://example.com/'), 'blocked');
    assert.equal(await tryFetch('https://ci3.googleusercontent.com/big.png'), 'blocked');
    assert.equal(await tryFetch('data:text/plain,x'), 'ok');
  });

  /** 選取第一個符合的文字 */
  const select = async (text) => {
    await editor.eval(`(() => {
    const w = document.createTreeWalker(document.querySelector('.mail'), NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const i = n.data.indexOf(${JSON.stringify(text)});
      if (i < 0) continue;
      getSelection().setBaseAndExtent(n, i, n, i + ${text.length});
      return;
    }
    throw new Error('找不到文字');
  })()`);
    await editor.waitFor("!document.getElementById('redact-btn').disabled");
  };
  const press = async (key, code, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp']) await editor.send('Input.dispatchKeyEvent', { type, key, code, modifiers, windowsVirtualKeyCode: code.charCodeAt(3) || 13 });
  };
  const html = () => editor.eval("document.querySelector('.mail').outerHTML");
  const count = () => editor.eval("document.getElementById('redact-count').textContent");
  const click = (sel) => editor.eval(`document.querySelector(${JSON.stringify(sel)}).click()`);

  await step('注音輸入法下按 R 也能遮蔽，並提示相同文字', async () => {
    await select('王小明');
    await press('ㄐ', 'KeyR');
    assert.equal(await count(), '已遮蔽 1 處');
    assert.equal(await editor.eval("document.getElementById('same-text').textContent"), '信中還有 2 處相同文字');
    await click('#same-apply');
    assert.ok(!(await html()).includes('王小明'));
  });

  await step('遮蔽寄件人後，頭像照片變成純黑', async () => {
    await editor.waitFor("document.querySelector('.meta img.avatar').naturalWidth === 1");
    const bg = await editor.eval("getComputedStyle(document.querySelector('.meta img.avatar')).backgroundColor");
    assert.equal(bg, 'rgb(0, 0, 0)');
  });

  await step('復原與重做快速鍵', async () => {
    await press('z', 'KeyZ', 4);
    assert.equal(await count(), '已遮蔽 1 處');
    await press('z', 'KeyZ', 4);
    assert.ok((await html()).includes('王小明'));
    await press('Z', 'KeyZ', 12);
    await press('Z', 'KeyZ', 12);
    assert.equal(await count(), '已遮蔽 3 處');
    assert.ok(!(await html()).includes('王小明'));
  });

  await step('三擊最後一段可以遮蔽', async () => {
    const p = await editor.eval("(() => { const e = [...document.querySelectorAll('.mail-body p')].at(-1); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; })()");
    for (const clickCount of [1, 2, 3]) {
      for (const type of ['mousePressed', 'mouseReleased']) await editor.send('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount });
    }
    await editor.waitFor("!document.getElementById('float-redact').hidden");
    await click('#float-redact');
    assert.ok(!(await html()).includes('最後一段機密文字'));
  });

  await step('點一下圖片就能遮蔽，鍵盤也能取消', async () => {
    await click('.mail-body img');
    await editor.waitFor("!document.getElementById('redact-btn').disabled");
    await click('#redact-btn');
    const size = await editor.eval("(() => { const r = document.querySelector('.mail-body .redact-img').getBoundingClientRect(); return [r.width, r.height]; })()");
    assert.deepEqual(size, [400, 200]);
    await editor.eval("document.querySelector('.mail-body .redact-img').focus()");
    await press('Enter', 'Enter');
    assert.equal(await editor.eval("document.querySelectorAll('.mail-body img').length"), 1);
  });

  await step('找出個資，確認後才遮蔽，包含隱藏的引用', async () => {
    await click('#scan-btn');
    const list = await editor.eval("document.getElementById('scan-list').innerText");
    for (const s of ['Email', '電話', '地址', '金額']) assert.ok(list.includes(s), s);
    assert.ok((await editor.eval("document.getElementById('scan-note').textContent")).includes('1 處在目前隱藏的內容裡'));
    assert.ok((await html()).includes('0900-000-123'), '還沒確認前不遮蔽');
    await click('#scan-apply');
    const after = await html();
    for (const s of ['0900-000-123', '0911-222-333', '480,000', '範例路', 'ming.wang', 'meiling@']) assert.ok(!after.includes(s), s);
  });

  /** 等下載完成並讀出 PNG */
  async function download(n) {
    const before = new Set(readdirSync(downloads));
    await click('#download-btn');
    for (let i = 0; i < 200; i++) {
      const files = readdirSync(downloads).filter((f) => !before.has(f));
      if (files.length === n && files.every((f) => f.endsWith('.png'))) {
        await editor.waitFor("!document.getElementById('download-btn').disabled");
        return files.sort().map((name) => {
          const data = readFileSync(join(downloads, name));
          return { name, data, width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
        });
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`下載逾時：${readdirSync(downloads)}`);
  }

  await step('單張匯出：尺寸正確，黑條是純黑，沒有殘留的編輯提示', async () => {
    const box = await editor.eval("(() => { const f = document.getElementById('frame'); return { w: f.clientWidth, h: f.clientHeight }; })()");
    const [file] = await download(1);
    assert.deepEqual([file.width, file.height], [box.w * 2, box.h * 2]);
    assert.match(file.name, /^關於 2027 年度合作方案與報價確認_\d{8}-\d{6}\.png$/);
    const bad = await editor.eval(`(async () => {
      const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,${file.data.toString('base64')}')).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const ctx = c.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const base = document.getElementById('frame').getBoundingClientRect();
      const bad = [];
      let bars = 0;
      for (const el of document.querySelectorAll('.redact')) for (const r of el.getClientRects()) {
        if (r.width < 8) continue;
        bars++;
        const x = Math.round((r.left - base.left + 3) * 2), y = Math.round((r.top - base.top + 3) * 2);
        const { data } = ctx.getImageData(x, y, Math.max(1, Math.floor((r.width - 6) * 2)), Math.max(1, Math.floor((r.height - 6) * 2)));
        for (let i = 0; i < data.length; i += 4) if (data[i] || data[i + 1] || data[i + 2]) { bad.push([x, y]); break; }
      }
      const a = document.querySelector('.meta .avatar').getBoundingClientRect();
      const mid = ctx.getImageData((a.left - base.left + a.width / 2) * 2, (a.top - base.top + a.height / 2) * 2, 1, 1).data;
      if (mid[0] || mid[1] || mid[2]) bad.push('頭像');
      return bars > 10 ? bad : ['黑條太少', bars];
    })()`);
    assert.deepEqual(bad, []);
  });

  await step('主旨有遮蔽時，檔名不會出現主旨', async () => {
    await select('合作方案');
    await click('#redact-btn');
    const [file] = await download(1);
    assert.match(file.name, /^gmail-share_/);
  });

  await step('複製圖片到剪貼簿', async () => {
    await click('#copy-btn');
    await editor.waitFor("document.getElementById('toast').textContent !== '已開始下載 PNG'");
    assert.equal(await editor.eval("document.getElementById('toast').textContent"), '圖片已複製到剪貼簿');
  });
  await editor.send('Page.close');

  await step('轉寄信的內容都在引用裡時，會自動顯示', async () => {
    await setBody('<br><div class="gmail_quote">---------- Forwarded message ---------<p>轉寄的內容</p></div>');
    const page = await openEditor();
    assert.ok((await page.eval("document.querySelector('.mail-body').innerText")).includes('轉寄的內容'));
    await page.send('Page.close');
  });

  await step('圖片一直沒有回應時，逾時後照樣開啟並顯示佔位框', async () => {
    await setBody('<p>內文</p><img src="https://ci3.googleusercontent.com/hang.png">');
    const page = await openEditor({ wait: 20_000 });
    assert.equal(await page.eval("document.querySelectorAll('.img-placeholder').length"), 1);
    await page.send('Page.close');
  });

  await step('很長的信件：單張會自動切開而不是縮小，分頁高度一致', async () => {
    await setBody(Array.from({ length: 420 }, (_, i) => `<p>第 ${i + 1} 行測試內容</p>`).join(''));
    const long = await openEditor();
    const total = await long.eval("document.getElementById('frame').clientHeight");
    assert.ok(total > 8192);
    assert.equal(await long.eval("document.getElementById('copy-btn').disabled"), true);
    const n = Number((await long.eval("document.getElementById('download-btn').textContent")).match(/\d+/)[0]);
    const before = new Set(readdirSync(downloads));
    await long.eval("document.getElementById('download-btn').click()");
    let files = [];
    for (let i = 0; i < 400 && files.length < n; i++) {
      await new Promise((r) => setTimeout(r, 50));
      files = readdirSync(downloads).filter((f) => !before.has(f) && f.endsWith('.png'));
    }
    const sizes = files.map((f) => readFileSync(join(downloads, f))).map((d) => [d.readUInt32BE(16), d.readUInt32BE(20)]);
    assert.ok(sizes.every(([w, h]) => w === 1640 && h <= 16384));
    assert.equal(sizes.reduce((sum, [, h]) => sum + h, 0), total * 2);
    await long.eval("document.querySelector('input[name=paged][value=\"1\"]').click()");
    const pages = Number((await long.eval("document.getElementById('download-btn').textContent")).match(/\d+/)[0]);
    assert.ok(pages > n);
  });

  await step('整個過程沒有連到預期以外的網址', async () => assert.deepEqual(outside, []));
  console.log(`\n${passed} 項通過`);
} finally {
  await chrome.close();
}
