// 把 package.json 的版本號同步到說明網站的版本標籤。npm version 會自動執行
import { readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
for (const path of ['docs/index.html', 'docs/changelog/index.html']) {
  const html = readFileSync(path, 'utf8');
  const next = html.replace(/(class="version-tag">)v[^<]+/, `$1v${version}`);
  if (!next.includes(`class="version-tag">v${version}<`)) throw new Error(`${path} 找不到版本標籤`);
  writeFileSync(path, next);
}
if (!readFileSync('docs/changelog/index.html', 'utf8').includes(`id="v${version}"`)) {
  console.warn(`提醒：docs/changelog/index.html 還沒有 v${version} 的更新內容`);
}
console.log(`網站版本標籤已更新為 v${version}`);
