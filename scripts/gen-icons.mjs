// 產生擴充功能圖示（不依賴外部套件的最小 PNG 編碼器）
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function icon(size) {
  const px = new Uint8Array(size * size * 4);
  const r = size * 0.22;
  const inRounded = (x, y, x0, y0, x1, y1, rad) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const cx = Math.min(Math.max(x, x0 + rad), x1 - rad);
    const cy = Math.min(Math.max(y, y0 + rad), y1 - rad);
    return (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const fx = x + 0.5, fy = y + 0.5;
      if (!inRounded(fx, fy, 0, 0, size, size, r)) continue;
      // 背景漸層：紫 → 藍
      const t = (fx + fy) / (2 * size);
      let c = [Math.round(124 + (59 - 124) * t), Math.round(58 + (130 - 58) * t), Math.round(237 + (246 - 237) * t)];
      // 白色信紙卡片
      const m = size * 0.2;
      if (inRounded(fx, fy, m, size * 0.24, size - m, size * 0.76, size * 0.06)) {
        c = [255, 255, 255];
        // 兩條灰色文字線與一條黑色遮蔽條
        const lx0 = size * 0.3, lx1 = size * 0.7, h = Math.max(1, size * 0.07);
        if (fy > size * 0.34 && fy < size * 0.34 + h && fx > lx0 && fx < lx1) c = [200, 200, 210];
        if (fy > size * 0.46 && fy < size * 0.46 + h * 1.3 && fx > lx0 && fx < lx1) c = [0, 0, 0];
        if (fy > size * 0.6 && fy < size * 0.6 + h && fx > lx0 && fx < size * 0.58) c = [200, 200, 210];
      }
      px.set([...c, 255], i);
    }
  }
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(px.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const s of [16, 48, 128]) writeFileSync(`public/icons/icon${s}.png`, icon(s));
console.log('icons generated');
