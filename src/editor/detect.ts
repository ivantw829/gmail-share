/**
 * 用規則找出可能的個資。只負責找，要不要遮蔽由使用者決定。
 * 規則以臺灣常見格式為主，一定會有漏網之魚，介面上要提醒使用者自己再看一次。
 */
import type { Span } from './text-index';

export const KINDS = {
  email: 'Email',
  id: '身分證、居留證',
  card: '信用卡號',
  code: '帳號、統編、驗證碼',
  phone: '電話',
  address: '地址',
  amount: '金額',
} as const;

export type Kind = keyof typeof KINDS;

export interface Hit extends Span {
  kind: Kind;
}

const digits = (s: string) => s.replace(/\D/g, '');

/** 信用卡號檢查碼 */
export function isCard(s: string): boolean {
  const d = digits(s);
  if (d.length < 13 || d.length > 19 || !/^[2-6]/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    sum += n;
  }
  return sum % 10 === 0;
}

const ID_LETTERS = 'ABCDEFGHJKLMNPQRSTUVXYWZIO';

/** 身分證字號與新舊式居留證號碼的檢查碼 */
export function isTaiwanId(s: string): boolean {
  if (!/^[A-Z][1289A-D]\d{8}$/i.test(s)) return false;
  const code = (ch: string) => ID_LETTERS.indexOf(ch.toUpperCase()) + 10;
  const first = code(s[0]);
  const second = /\d/.test(s[1]) ? Number(s[1]) : code(s[1]) % 10;
  const rest = [second, ...[...s.slice(2)].map(Number)];
  const weights = [8, 7, 6, 5, 4, 3, 2, 1, 1];
  const sum = Math.floor(first / 10) + (first % 10) * 9 + rest.reduce((acc, n, i) => acc + n * weights[i], 0);
  return sum % 10 === 0;
}

const re = String.raw;
const HAN = re`\p{Script=Han}`;
const CITY =
  '(?:[臺台][北中南東]市|[臺台]東縣|新[北竹]市|桃園[市縣]|高雄市|基隆市|嘉義[市縣]|新竹縣|苗栗縣|彰化縣|南投縣|雲林縣|屏東縣|宜蘭縣|花蓮縣|澎湖縣|金門縣|連江縣)';
/** 沒寫縣市時，從鄉鎮市區開始認；若後面還有縣市就交給 CITY，避免多抓前面的字 */
const DISTRICT = re`(?!${HAN}{0,3}${CITY})${HAN}{1,3}[區鄉鎮市]`;
const FILL = re`[^\n，。；、：,;:\u{FFFC}]`;
const NUM = re`[\d一二三四五六七八九十百]+`;
const ADDRESS =
  re`(?:(?<!\d)\d{3,6}\s?)?(?:[臺台]灣(?:省)?)?(?:${CITY}|${DISTRICT})${FILL}{0,24}?[路街道巷村里段]` +
  re`${FILL}{0,20}?${NUM}(?:\s?之\s?\d+)?\s?號(?:\s?之\s?\d+)?(?:\s?${NUM}\s?樓(?:\s?之\s?\d+)?)?`;

/** 沒有路名的地址，例如「花蓮縣秀林鄉富世 291 號」。比較容易誤判，所以縣市與鄉鎮市區都要有 */
const VILLAGE_ADDRESS = re`(?:(?<!\d)\d{3,6}\s?)?${CITY}${HAN}{1,3}[區鄉鎮市]${HAN}{1,6}(?<!第)\s?\d+(?:\s?之\s?\d+)?\s?號(?:\s?之\s?\d+)?(?:\s?${NUM}\s?樓(?:\s?之\s?\d+)?)?`;

const CURRENCY = re`(?:NT\$|US\$|HK\$|NTD|TWD|USD|[$€£¥]|新[台臺]幣|[台臺]幣|美金|美元|人民幣|日幣)`;
const NUMBER = re`\d[\d,]*(?:\.\d+)?`;
const UNIT = re`\s?[萬億千]?\s?`;
const AMOUNT =
  re`${CURRENCY}\s?${NUMBER}(?:${UNIT}元|\s?[萬億千])?` +
  re`|(?<![\d.,])${NUMBER}${UNIT}(?:元(?![素件旦])|美元|美金|(?:USD|TWD|NTD)(?![A-Za-z]))`;

interface Rule {
  kind: Kind;
  re: RegExp;
  /** 額外檢查，例如檢查碼 */
  ok?: (match: string) => boolean;
}

/** 依序比對，重疊時以前面的規則為準。有 value 群組時只取該群組 */
const RULES: Rule[] = [
  { kind: 'email', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g },
  { kind: 'id', re: /(?<![A-Za-z0-9])[A-Za-z][1289A-Da-d]\d{8}(?![A-Za-z0-9])/g, ok: isTaiwanId },
  { kind: 'card', re: /(?<![\d-])\d(?:[ -]?\d){12,18}(?![\d-])/g, ok: isCard },
  {
    // 密碼可能沒有數字或含有符號，所以要求有冒號或「為、是」
    kind: 'code',
    re: /密碼\s{0,4}(?:為|是|[:：])\s{0,4}(?!https?:)(?<value>[!-~]{3,}[^\s.,;:()\u{80}-\u{10FFFF}](?: \d{3,}(?![^\s\p{P}]))*)/dgu,
  },
  {
    kind: 'code',
    re: /\b(?:(?:verification|security|confirmation|access|login|one-time) code|passcode|password|OTP|account (?:number|no\.?))\s{0,4}(?:is\b|[:=#])?\s{0,4}(?<value>(?=[!-~]*\d)[a-z0-9](?:[a-z0-9-]| (?=\d)){2,}[a-z0-9])/dgi,
    ok: (s) => digits(s).length >= 3,
  },
  { kind: 'code', re: /(?<![\w.,-])(?<value>\d{4,8}) is your [\w ]{0,30}code\b/dgi },
  {
    // 單看號碼分不出來，所以要求前面有說明文字
    kind: 'code',
    re: /(?:帳號|帳戶|戶號|統一編號|統編|驗證碼|認證碼|授權碼|護照號碼|護照(?=\s{0,4}[:：]?\s{0,4}[A-Z\d]\d{8}(?!\d))|密碼|\bPIN\b)(?:\s?[（(][^）)\n]{0,12}[）)])?\s{0,4}(?:為|是|[:：])?\s{0,4}(?<value>[A-Za-z0-9(](?:[A-Za-z0-9()-]| (?=[\d(])){2,}[A-Za-z0-9])/gd,
    ok: (s) => digits(s).length >= 3,
  },
  {
    // 手機、0800、市話（可帶分機）
    kind: 'phone',
    re: /(?<![\d.,-])(?:(?:\+?886[- ]?\(?0?\)?|0)9\d{2}[-. ]?\d{3}[-. ]?\d{3}|0[2-8]\.\d{3,4}\.\d{4}|0800[- ]?\d{3}[- ]?\d{3}|(?:\(0\d{1,3}\) ?|0\d{1,3}[- ]|\+886[- ]?\d{1,2}[- ]?)\d{3,4}[- ]?\d{3,4}|0[2-8]\d{7,8})(?: ?(?:#|分機|ext\.?) ?\d{1,6})?(?!\d)/gi,
  },
  {
    // 其他國際電話
    kind: 'phone',
    re: /(?<![\d+])\+\d{1,3}(?:[ -]?\(?\d{1,4}\)?){2,5}(?!\d)/g,
    ok: (s) => digits(s).length >= 9 && digits(s).length <= 15,
  },
  { kind: 'address', re: new RegExp(ADDRESS, 'gu') },
  { kind: 'address', re: new RegExp(VILLAGE_ADDRESS, 'gu') },
  { kind: 'amount', re: new RegExp(AMOUNT, 'gu') },
];

/**
 * 把號碼常用的全形字元與各種連字號換成半形，長度不變。
 * 全形逗號與冒號不換，它們是中文標點，換掉會和數字的千分位混淆。
 */
function toHalfWidth(text: string): string {
  return text
    .replace(/[０-９Ａ-Ｚａ-ｚ＋－．＠＃＄（）＿]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[\u2010-\u2015\u2212]/g, '-');
}

export function detect(original: string): Hit[] {
  const text = toHalfWidth(original);
  const hits: Hit[] = [];
  for (const rule of RULES) {
    for (const m of text.matchAll(rule.re)) {
      const value = m.groups?.value ?? m[0];
      const start = m.indices?.groups?.value?.[0] ?? m.index;
      const end = start + value.length;
      if (rule.ok && !rule.ok(value)) continue;
      if (hits.some((h) => h.start < end && h.end > start)) continue;
      hits.push({ kind: rule.kind, start, end });
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}
