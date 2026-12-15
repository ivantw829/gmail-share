// 把 dist/ 打包成 release/gmail-share-v版本號.zip，供 GitHub Releases 下載
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
if (!existsSync('dist/manifest.json')) throw new Error('找不到 dist/，請先執行 npm run build');

mkdirSync('release', { recursive: true });
const out = resolve(`release/gmail-share-v${version}.zip`);
rmSync(out, { force: true });
execFileSync('zip', ['-r', '-X', '-q', out, '.', '-x', '.DS_Store'], { cwd: 'dist', stdio: 'inherit' });
console.log(`已產生 ${out}`);
