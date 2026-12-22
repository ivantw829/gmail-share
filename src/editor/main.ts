import './styles/ui.css';
import './styles/base.css';
import './themes/dark.css';
import './themes/paper.css';
import './themes/gmail.css';

import type { EmailData } from '../shared/types';
import { isOnlyQuoted, renderEmail } from './render';
import { REDACT_CLASS } from './text-index';
import { $, toast } from './ui/dom';
import { setupExport } from './ui/export';
import { setupRedaction } from './ui/redaction';
import { SettingsPanel } from './ui/settings';

const frame = $('frame');

async function loadEmail(): Promise<EmailData | undefined> {
  const key = new URLSearchParams(location.search).get('key');
  return key ? ((await chrome.storage.session.get(key))[key] as EmailData | undefined) : undefined;
}

function showMessage(text: string) {
  const p = document.createElement('p');
  p.className = 'loading';
  p.textContent = text;
  frame.replaceChildren(p);
}

async function init() {
  let refreshExport = () => {};
  const settings = new SettingsPanel(frame, () => refreshExport());
  await settings.load();

  const data = await loadEmail();
  if (!data) {
    showMessage('找不到信件資料。信件只暫存到關閉瀏覽器為止，請回到 Gmail，在信件上按「分享成圖片」重新開啟。');
    return;
  }
  document.title = `${data.subject || '信件'}｜Gmail Share`;
  const mail = renderEmail(frame, data);
  setupRedaction(frame, mail);

  // 主旨有遮蔽時，檔名也不能出現主旨
  const baseName = () => (mail.querySelector(`.subject .${REDACT_CLASS}`) ? '' : data.subject);
  refreshExport = setupExport(frame, () => settings.current, baseName);
  refreshExport();

  if (!settings.current.showQuote && isOnlyQuoted(mail)) {
    settings.override({ showQuote: true });
    toast('這封信的內容都在引用區塊裡，已自動顯示');
  }
}

init().catch((err) => {
  console.error(err);
  showMessage(`載入失敗：${err instanceof Error ? err.message : String(err)}`);
});
