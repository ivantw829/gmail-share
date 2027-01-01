import { describe, expect, it } from 'vitest';
import { detect, isCard, isTaiwanId, type Kind } from '../src/editor/detect';
import { MASK } from '../src/editor/text-index';

/** 回傳「類別:文字」方便比對 */
const found = (text: string) => detect(text).map((h) => `${h.kind}:${text.slice(h.start, h.end)}`);

describe('檢查碼', () => {
  it('身分證與居留證', () => {
    expect(isTaiwanId('A123456789')).toBe(true);
    expect(isTaiwanId('A123456788')).toBe(false);
    expect(isTaiwanId('A800000014')).toBe(true); // 新式居留證
  });
  it('信用卡（公開的測試卡號）', () => {
    expect(isCard('4242 4242 4242 4242')).toBe(true);
    expect(isCard('4242 4242 4242 4241')).toBe(false);
  });
});

describe('detect', () => {
  const cases: [Kind, string, string][] = [
    ['email', '請寄到 wang.ming+a@example.com.tw，謝謝', 'wang.ming+a@example.com.tw'],
    ['id', '身分證 A123456789。', 'A123456789'],
    ['card', '卡號 4242-4242-4242-4242', '4242-4242-4242-4242'],
    ['phone', '手機0912-345-678', '0912-345-678'],
    ['phone', '手機 0912345678，', '0912345678'],
    ['phone', '+886 912 345 678', '+886 912 345 678'],
    ['phone', '電話 (02) 2345-6789 分機 12', '(02) 2345-6789 分機 12'],
    ['phone', '電話 04-2345678#33', '04-2345678#33'],
    ['phone', '客服 0800-000-123', '0800-000-123'],
    ['phone', 'call +1 415 555 0132', '+1 415 555 0132'],
    ['amount', '報價為新台幣 48,000 元（含稅）', '新台幣 48,000 元'],
    ['amount', '共 NT$1,200', 'NT$1,200'],
    ['amount', '預算 120 萬元', '120 萬元'],
    ['amount', '費用 3,500元', '3,500元'],
    ['address', '寄到臺北市中正區範例路二段 1 號 5 樓之 2，', '臺北市中正區範例路二段 1 號 5 樓之 2'],
    ['address', '100 台北市中正區範例路1號', '100 台北市中正區範例路1號'],
    ['address', '中正區範例路 1 號', '中正區範例路 1 號'],
    ['code', '匯款帳號：013-1234567890', '013-1234567890'],
    ['code', '統一編號 12345678', '12345678'],
    ['code', '您的驗證碼是 482913，請勿外流', '482913'],
    ['phone', '手機 0912.345.678', '0912.345.678'],
    ['phone', '電話 02.2345.6789', '02.2345.6789'],
    ['phone', '手機０９１２３４５６７８', '０９１２３４５６７８'],
    ['phone', '手機0912－345－678，', '0912－345－678'],
    ['phone', '電話（02）2345-6789', '（02）2345-6789'],
    ['address', '寄到花蓮縣秀林鄉富世291號', '花蓮縣秀林鄉富世291號'],
    ['amount', '小計，1,200 元', '1,200 元'],
    ['code', '護照 312345678', '312345678'],
    ['code', '密碼：abcdefgh', 'abcdefgh'],
    ['code', '密碼：Abc123!x（請勿外流）', 'Abc123!x'],
    ['code', '密碼：1234 5678', '1234 5678'],
    ['code', 'Your verification code is 482913.', '482913'],
    ['code', '482913 is your Example verification code', '482913'],
    ['code', 'Account Number: 1234567890', '1234567890'],
    ['code', '帳號\n\n1234 5678 9012', '1234 5678 9012'],
  ];
  it.each(cases)('%s：%s', (kind, text, expected) => {
    expect(found(text)).toContain(`${kind}:${expected}`);
  });

  it.each([
    '會議日期 2026-12-15 下午 2:30',
    '2026/12/15 到 2027/01/03',
    '版本 0.3.0，編號 20261215',
    '付款條件為簽約後 30 天內支付 50%',
    '第 3 元素，10 公里，1,000 人',
    '密碼請另外索取',
    '請到這個區域的道路旁等候',
    '這是帳號設定的說明',
    '護照 2027 年到期',
    'Password: click here to reset',
    'The account number is required by 2027',
    '重設密碼：https://example.com/reset',
    '臺北市中正區公所第 3 號公告',
    'ISBN 978-986-123-456-7',
  ])('不誤判：%s', (text) => {
    expect(found(text)).toEqual([]);
  });

  it('不會跨段落拼出號碼，也不會比對已遮蔽的內容', () => {
    expect(found('0912\n345678')).toEqual([]);
    expect(found(`電話 ${MASK.repeat(4)}-345-678`)).toEqual([]);
  });
});
