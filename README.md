# Gmail Share：信件轉圖片

Chrome 擴充功能。在 Gmail 開啟的信件上按「分享成圖片」，就能把信件轉成精美的 PNG，匯出前可以反白任何段落，把它遮成純黑的機密條。

## 功能

- **四種主題**：卡片（漸層背景＋圓角白卡）、深色、極簡紙張（襯線字）、仿 Gmail 原樣
- **三種寬度**：窄 480、標準 640、寬 820（匯出為 2 倍解析度）
- **顯示選項**：寄件人頭像、Email 地址、收件人、日期、引用的舊信件、底部浮水印
- **遮蔽機密**：在預覽中反白文字（可跨段落、跨表格，主旨與寄件人也可以）或圖片，按「遮蔽」或鍵盤 `R`（也可用 ⌘/Ctrl+Shift+X）。點黑條可以取消
- **匯出**：下載 PNG，或直接複製圖片到剪貼簿

### 遮蔽的安全性

遮蔽時，黑條裡的原文會被換成等寬的空白字元，原文只留在編輯器的記憶體中（取消遮蔽時才還原）。所以匯出的圖片與預覽的 DOM 裡都沒有原文，不會因為透明度或字型問題露出來。主旨有遮蔽時，下載檔名也不會用主旨。

## 安裝（開發版）

```bash
npm install
npm run build
```

1. 打開 `chrome://extensions`，開啟右上角「開發人員模式」
2. 按「載入未封裝項目」，選擇專案中的 `dist/` 資料夾
3. 重新整理 Gmail，打開任一封信，在信件標頭右側就會看到「分享成圖片」按鈕

開發時可以用 `npm run dev` 熱更新。

## 指令

| 指令 | 說明 |
| --- | --- |
| `npm run dev` | 開發模式（熱更新） |
| `npm run build` | 型別檢查並建置到 `dist/` |
| `npm test` | 執行遮蔽邏輯的單元測試（Vitest + jsdom） |
| `node scripts/gen-icons.mjs` | 重新產生擴充功能圖示 |

## 專案結構

```
src/
  content/          Gmail 頁面上的 content script
    gmail-selectors.ts  Gmail DOM 選擇器（Gmail 改版時只需改這裡）
    extract.ts          擷取信件欄位、把圖片轉成 data URL
    index.ts            偵測開信並注入按鈕
  background/       Service worker：跨網域抓圖、暫存信件資料、開啟編輯器
  editor/           編輯器頁面
    render.ts           清理內文（DOMPurify）並渲染版面
    redact.ts           遮蔽邏輯
    export.ts           html-to-image 匯出 PNG、下載、複製
    styles/ themes/     編輯器介面與四種主題樣式
tests/              單元測試
```

## 已知限制

- Gmail 的 class 名稱是混淆過的，Gmail 改版時按鈕可能消失，需要更新 `src/content/gmail-selectors.ts`
- 收件人只抓得到信件標頭顯示的「寄給」名單，副本（CC）需要展開詳細資料才看得到，目前不處理
- 深色主題會把信件原本的文字顏色與背景色統一改成主題色，電子報類的花俏排版會變得比較樸素
