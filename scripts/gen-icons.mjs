// 產生擴充功能圖示：有紙張質感的信封＋紅色封蠟
// 不依賴外部套件：自己做向量填色、超取樣抗鋸齒與 PNG 編碼
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

// ---------- PNG 編碼 ----------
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
function encodePng(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let i = 0; i < size * 4; i++) raw[y * (size * 4 + 1) + 1 + i] = rgba[y * size * 4 + i];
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

// ---------- 幾何工具（座標皆為 0..1） ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** 圓角矩形的帶號距離（內部為負） */
function sdRoundRect(x, y, x0, y0, x1, y1, r) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const hx = (x1 - x0) / 2 - r, hy = (y1 - y0) / 2 - r;
  const dx = Math.abs(x - cx) - hx, dy = Math.abs(y - cy) - hy;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}
/** 點到線段的距離 */
function distSeg(px, py, ax, ay, bx, by) {
  const t = clamp(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
}
/** 點是否在三角形內 */
function inTri(px, py, a, b, c) {
  const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
  const P = [px, py];
  const d1 = s(P, a, b), d2 = s(P, b, c), d3 = s(P, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
/** 穩定的雜訊（紙張纖維顆粒） */
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function valueNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// ---------- 配色 ----------
const C = {
  paper: hex('#f3e8cf'),
  side: hex('#eadbb9'),
  bottom: hex('#f6edd8'),
  flap: hex('#e6d3a9'),
  edge: hex('#b89c69'),
  crease: hex('#c9b083'),
  wax: hex('#b8322b'),
  waxDark: hex('#7e1d18'),
  waxLight: hex('#e0675c'),
};

// 信封尺寸
const L = 0.07, R = 0.93, T = 0.2, B = 0.8, RAD = 0.045;
const CX = 0.5, FLAP_TIP = 0.56; // 封口蓋尖端
const SEAL_Y = 0.535, SEAL_R = 0.115;

/** 回傳某點的 [r,g,b,a]（0..255, a 0..1） */
function shade(x, y, size) {
  const detail = size >= 48;
  const px = 1 / size; // 一個像素在正規化座標中的寬度
  const d = sdRoundRect(x, y, L, T, R, B, RAD);

  // 信封外：只有柔和陰影
  if (d > 0) {
    const sd = sdRoundRect(x, y - 0.035, L + 0.02, T + 0.03, R - 0.02, B + 0.01, RAD);
    const a = sd > 0 ? Math.exp(-((sd / 0.035) ** 2)) * 0.32 : 0.32;
    return [70, 50, 25, a];
  }

  // 紙面基礎色：依區塊決定（側邊、底部、封口蓋）
  let col = C.paper;
  const tl = [L, T], tr = [R, T], bl = [L, B], br = [R, B], mid = [CX, 0.5];
  if (inTri(x, y, tl, bl, mid)) col = C.side;
  if (inTri(x, y, tr, br, mid)) col = C.side;
  if (inTri(x, y, bl, br, [CX, 0.47])) col = C.bottom;
  const inFlap = inTri(x, y, tl, tr, [CX, FLAP_TIP]);

  // 封口蓋下方的落影
  if (!inFlap) {
    const df = Math.min(distSeg(x, y, L, T, CX, FLAP_TIP), distSeg(x, y, R, T, CX, FLAP_TIP));
    if (y > T) col = mix(col, C.crease, Math.exp(-((df / 0.03) ** 2)) * 0.55);
  }
  if (inFlap) {
    // 封口蓋由上往下稍微變亮，像被光照到的紙
    col = mix(C.flap, C.paper, clamp((y - T) / (FLAP_TIP - T)) * 0.35);
  }

  // 底部折線
  const dc = Math.min(distSeg(x, y, L, B, CX, 0.47), distSeg(x, y, R, B, CX, 0.47));
  col = mix(col, C.crease, clamp(1 - dc / (px * 1.2)) * 0.6);
  // 封口蓋邊緣的細線
  const de = Math.min(distSeg(x, y, L, T, CX, FLAP_TIP), distSeg(x, y, R, T, CX, FLAP_TIP));
  col = mix(col, C.edge, clamp(1 - de / (px * 1.1)) * 0.55);

  // 紙張纖維顆粒與輕微暈光
  if (detail) {
    const n = valueNoise(x * 90, y * 90) * 0.6 + valueNoise(x * 260, y * 260) * 0.4;
    const fiber = valueNoise(x * 18, y * 220); // 橫向纖維
    const k = (n - 0.5) * 18 + (fiber - 0.5) * 8;
    col = col.map((v) => v + k);
  }
  const vignette = clamp(Math.hypot(x - 0.5, y - 0.48) / 0.6);
  col = col.map((v) => v * (1 - vignette * 0.08));

  // 信封外框
  col = mix(col, C.edge, clamp(1 + d / (px * 1.3)) * 0.7);

  // 封蠟
  const sx = x - CX, sy = y - SEAL_Y;
  // 不規則的邊緣：用角度調變半徑，像融化的蠟
  const ang = Math.atan2(sy, sx);
  const wobble = detail ? 0.005 * Math.sin(ang * 5 + 0.6) + 0.003 * Math.sin(ang * 9 + 2) : 0;
  const rr = Math.hypot(sx, sy);
  const sealD = rr - (SEAL_R + wobble);
  // 封蠟落影
  const shadowD = Math.hypot(sx - 0.01, sy - 0.02) - SEAL_R;
  if (sealD > 0 && shadowD < 0.04) col = mix(col, [90, 40, 20], clamp(1 - shadowD / 0.04) * 0.35);
  if (sealD < px) {
    const cover = clamp(0.5 - sealD / px);
    // 立體感：左上亮、右下暗
    const light = clamp(0.5 - (sx + sy) / (SEAL_R * 2.6));
    let w = mix(C.waxDark, C.wax, 0.45 + light * 0.55);
    if (detail) {
      // 內圈壓印的凹槽
      const ring = Math.abs(rr - SEAL_R * 0.66);
      w = mix(w, C.waxDark, clamp(1 - ring / (SEAL_R * 0.09)) * 0.65);
      // 中央壓印：簡單的信封符號（V 字）
      const vDist = Math.abs(sy - (SEAL_R * 0.18 - Math.abs(sx) * 0.8));
      if (Math.abs(sx) < SEAL_R * 0.38) {
        w = mix(w, C.waxDark, clamp(1 - vDist / (SEAL_R * 0.08)) * 0.8);
      }
      // 高光
      const hl = Math.hypot(sx + SEAL_R * 0.35, sy + SEAL_R * 0.4);
      w = mix(w, C.waxLight, Math.exp(-((hl / (SEAL_R * 0.28)) ** 2)) * 0.6);
    }
    col = mix(col, w, cover);
  }

  return [...col.map((v) => clamp(v, 0, 255)), 1];
}

function render(size) {
  const SS = 4; // 每個像素 4x4 超取樣
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < SS; j++) {
        for (let i = 0; i < SS; i++) {
          const [cr, cg, cb, ca] = shade((x + (i + 0.5) / SS) / size, (y + (j + 0.5) / SS) / size, size);
          r += cr * ca; g += cg * ca; b += cb * ca; a += ca;
        }
      }
      const o = (y * size + x) * 4;
      const n = SS * SS;
      out[o + 3] = Math.round((a / n) * 255);
      if (a > 0) {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
      }
    }
  }
  return out;
}

const sizes = process.argv.slice(2).map(Number).filter(Boolean);
for (const s of sizes.length ? sizes : [16, 32, 48, 128]) {
  writeFileSync(`public/icons/icon${s}.png`, encodePng(s, render(s)));
}
console.log('icons generated');
