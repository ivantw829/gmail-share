export interface Person {
  name: string;
  email: string;
}

export interface EmailData {
  subject: string;
  from: Person;
  to: Person[];
  /** 顯示用日期字串（Gmail 的完整時間） */
  date: string;
  /** 已轉成 data URL 的頭像，沒有則為空字串 */
  avatar: string;
  /** 原始內文 HTML（編輯器端再清理） */
  bodyHtml: string;
  /** 來源網址，僅供記錄 */
  sourceUrl: string;
}

export type Message =
  | { type: 'fetchImage'; url: string }
  | { type: 'openEditor'; data: EmailData };

export interface FetchImageResult {
  ok: boolean;
  dataUrl?: string;
}

export const STORAGE_PREFIX = 'email:';
