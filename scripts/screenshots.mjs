// 重新產生網站與 README 用的編輯器截圖（示範信件為虛構）
//   npm run build && node scripts/screenshots.mjs
import { writeFileSync } from 'node:fs';
import { demoBody } from './lib/gmail-fixture.mjs';
import { start } from './lib/extension.mjs';

const { chrome, openEditor } = await start(demoBody);
try {
  const page = await openEditor({ width: 1440, height: 1080, scale: 2 });
  const click = (id) => page.eval(`document.getElementById('${id}').click()`);
  // 先遮蔽 Email、電話與地址，再重新掃描，讓畫面同時看得到黑條與黃色標示
  await click('scan-btn');
  await page.eval("[...document.querySelectorAll('#scan-list label')].find((l) => l.textContent.includes('金額')).click()");
  await click('scan-apply');
  await click('scan-btn');
  await page.eval("[...document.querySelectorAll('#scan-list label')].find((l) => l.textContent.includes('金額')).click()");
  await page.eval("document.activeElement.blur(); document.querySelector('.panel-scroll').scrollTop = 0");
  await page.eval("document.getElementById('toast').classList.remove('show')");
  await new Promise((r) => setTimeout(r, 500));
  writeFileSync('docs/assets/screenshot-editor.webp', await page.screenshot({ format: 'webp', quality: 82 }));
  console.log('已更新 docs/assets/screenshot-editor.webp');
} finally {
  await chrome.close();
}
