<p align="center">
  <img src="public/icons/icon128.png" width="96" height="96" alt="Gmail Share 圖示">
</p>

<h1 align="center">Gmail Share</h1>

<p align="center">
  把 Gmail 信件轉成精美的圖片，機密段落反白就塗黑。
</p>

<p align="center">
  <a href="https://github.com/ivantw829/gmail-share/releases/latest"><img src="https://img.shields.io/github/v/release/ivantw829/gmail-share?label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=b8322b" alt="最新版本"></a>
  <img src="https://img.shields.io/badge/Manifest-V3-3d3929" alt="Manifest V3">
  <img src="https://img.shields.io/badge/%E8%B3%87%E6%96%99-%E5%8F%AA%E5%9C%A8%E6%9C%AC%E6%A9%9F%E8%99%95%E7%90%86-b8322b" alt="資料只在本機處理">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-3d3929" alt="MIT License"></a>
</p>

<p align="center">
  <a href="https://github.com/ivantw829/gmail-share/releases/latest"><b>下載最新版</b></a>
  ・
  <a href="https://ivantw829.github.io/gmail-share/"><b>使用教學</b></a>
  ・
  <a href="https://github.com/ivantw829/gmail-share/issues">問題回報</a>
</p>

<p align="center">
  <img src="docs/assets/screenshot-editor.webp" alt="Gmail Share 編輯器：紙張主題的信件預覽，Email、電話與地址已遮成黑條，金額以黃色標示為可能的個資" width="760">
</p>

---

Gmail Share 是 Chrome 擴充功能。在 Gmail 開啟的信件上按「分享成圖片」，就會開啟編輯器，把信件排成紙張、深色或仿 Gmail 原樣風格的 PNG。匯出前可以反白任何文字或圖片，遮成純黑的機密條，也可以一鍵找出電話、地址等可能的個資。遮蔽後，原文會從圖片中真正移除。不需要註冊帳號，沒有自己的伺服器，信件只在你的瀏覽器裡處理。

> 這是**非官方**的開源專案，與 Google 沒有隸屬或合作關係，也未經 Google 認可。「Gmail」是 Google LLC 的商標，這裡只用來說明本工具適用的網站。
>
> **本專案由 Anthropic 的 Claude 開發。** 作者提供需求，程式碼、介面文字、圖示、文件與測試都由 Claude 在 Claude Code 中撰寫，0.1 到 0.2 版使用 Claude Opus 5.5，0.3.0 版起使用 Claude Opus 5.6。詳見[關於這個專案的開發方式](#關於這個專案的開發方式)。

## 目錄

**給使用者**：[為什麼需要](#為什麼需要-gmail-share)・[安裝](#安裝)・[使用方式](#使用方式)・[功能](#功能)・[隱私](#隱私)・[使用限制](#使用限制)・[常見問題](#常見問題)・[問題回報](#問題回報)

**給開發者**：[從原始碼建置與測試](#從原始碼建置與測試)・[發布新版本](#發布新版本)・[運作方式](#運作方式)・[Gmail 改版時最容易壞的地方](#gmail-改版時最容易壞的地方)・[專案結構](#專案結構)・[開發方式](#關於這個專案的開發方式)・[授權](#授權)

## 為什麼需要 Gmail Share

要把一封信給別人看，常見做法是直接截圖，再用修圖軟體把電話、地址或金額塗掉。截圖的版面不好看，塗的時候也容易漏掉，或是塗得不夠黑。

裝了 Gmail Share 之後，流程變成這樣：

1. 在信件上按「分享成圖片」
2. 挑主題，反白要遮蔽的地方按 <kbd>R</kbd>
3. 下載 PNG，或直接複製貼到聊天室

## 安裝

目前還沒上架 Chrome 線上應用程式商店，請從 GitHub Releases 下載：

1. 到 [Releases](https://github.com/ivantw829/gmail-share/releases/latest) 下載 `gmail-share-v版本號.zip`，解壓縮到一個不會被刪掉的資料夾
2. 打開 `chrome://extensions`，開啟右上角「開發人員模式」
3. 按「載入未封裝項目」，選擇剛才解壓縮出來的資料夾
4. 重新整理已經開著的 Gmail 分頁，打開任一封信，標頭右側出現「分享成圖片」按鈕就成功了

更新時，下載新版覆蓋同一個資料夾，到 `chrome://extensions` 按 Gmail Share 的重新載入，再重新整理 Gmail。

需要 Google Chrome 112 以上，只支援 Gmail 網頁版（`mail.google.com`）。

## 使用方式

### 轉成圖片

1. 在 Gmail 打開一封信，按信件標頭右側的「分享成圖片」
2. 新分頁會開啟編輯器，左邊是預覽，右邊是設定
3. 選主題（紙張、深色、原樣）與寬度（窄 640、標準 820、寬 1000）
4. 勾選要顯示的內容：寄件人頭像、Email 地址、收件人、日期、引用的舊信件、底部浮水印

### 遮蔽機密

1. 在預覽中反白要遮蔽的文字，可以跨段落、跨表格，主旨和寄件人也可以。圖片只要點一下就能選取
2. 按反白處旁邊浮出的「遮蔽」、右側的「遮蔽選取內容」，或鍵盤 <kbd>R</kbd>（也可以用 <kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>X</kbd>）
3. 信中還有相同文字時，畫面下方會出現「一併遮蔽」
4. 按「找出可能的個資」，會用黃色標出電話、Email、身分證字號、信用卡號、帳號、地址與金額，取消不需要的類別後再按遮蔽
5. 想取消就點一下黑條，同一次選取產生的黑條會一起取消。<kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>Z</kbd> 復原，加上 <kbd>Shift</kbd> 重做

找出個資是輔助功能，認不出姓名，也可能漏掉或誤判，匯出前請自己從頭看過一次。

### 匯出

- **下載 PNG**：2 倍解析度。檔名預設是信件主旨，主旨裡有遮蔽時改用 `gmail-share_時間`
- **複製圖片**：複製到剪貼簿，可以直接貼到 LINE、Slack、簡報
- **長信分頁**：把長信切成多張接近 A4 比例的圖片，切點會避開文字和圖片

## 功能

- **三種主題**：極簡紙張（襯線字，預設）、深色、仿 Gmail 原樣
- **三種寬度**：窄 640、標準 820（預設）、寬 1000，匯出為 2 倍解析度
- **反白就遮蔽**：跨段落、跨表格都可以，圖片會整張換成黑色方塊
- **找出可能的個資**：在本機用規則比對，標示後由你確認才遮蔽
- **遮蔽相同文字**：同一個名字或號碼出現多次時，可以一次遮完，英文不分大小寫
- **復原與重做**：每一步遮蔽都可以救回
- **長信分頁**：超長的信切成多張匯出，不會縮小變模糊
- **原文真的被移除**：黑條裡的文字會換成佔位字元，原文只留在編輯器記憶體中，匯出的圖片和預覽的 DOM（包含連結的隱藏屬性）都找不到原文
- **引用的舊信自動收合**：回信底下的引用內容預設隱藏，需要時再勾選顯示
- **圖片不會破圖**：信件裡的圖片、背景與頭像會先轉存成內嵌資料，抓不到時顯示佔位框
- **記住偏好**：主題、寬度與顯示選項記在本機，下次直接套用

## 隱私

- 信件只在你的瀏覽器裡處理，沒有自己的伺服器，不上傳任何資料
- 只有在你按下「分享成圖片」時，才會讀取那一封信
- 信件資料暫存在 `chrome.storage.session`，關閉瀏覽器就清掉，最多保留最近 3 封
- 權限只有 `storage`、`downloads`、`clipboardWrite`。網站權限只有 `mail.google.com`、`*.googleusercontent.com` 與 `*.gstatic.com`，用來以你的登入狀態讀取信件中的圖片
- 編輯器頁面設有內容安全政策（CSP），對外的連線請求會由 Chrome 直接擋下

## 使用限制

- 只支援 Gmail 網頁版的單封信件，不支援 Gmail App 或其他信箱
- 收件人只抓得到信件標頭顯示的「寄給」名單，副本（CC）不會出現在圖片上
- 找出個資以台灣常見的格式為主，不能取代人工檢查
- 單張圖片的高度上限是 16,384 px，更長的信會自動分成多張下載，無法直接複製
- 深色主題會把信件原本的文字與背景顏色統一成主題色，電子報類的排版會變得比較樸素
- Gmail 的頁面結構不是公開 API，Gmail 改版就可能失效，遇到時請回報
- 只在 Google Chrome 上開發與測試

## 常見問題

**Q：遮蔽過的內容，有辦法從圖片還原嗎？**
不行。遮蔽時原文就已經從預覽中換成佔位字元，PNG 是從這個畫面產生的，圖片裡只有黑色方塊。黑條長度大致對應原文長度，如果連字數都不想透露，可以連前後文一起遮。

**Q：信件會被上傳到哪裡嗎？**
不會。唯一的網路請求發生在你按下「分享成圖片」時，會以你的登入狀態讀取信件裡的圖片，和你在 Gmail 看信時載入的是同一批。

**Q：找不到按鈕，或按了沒反應？**
安裝或更新後要重新整理 Gmail 分頁。還是不行的話，可能是 Gmail 改版了，請到 [Issues](https://github.com/ivantw829/gmail-share/issues) 回報。

**Q：可以一次轉換整串對話嗎？**
目前每次轉一封。對話串裡每一封展開的信件都有自己的按鈕。

**Q：複製圖片失敗？**
剪貼簿寫入需要在頁面上實際點擊，而且編輯器分頁要在前景。還是失敗的話，改用「下載 PNG」。

## 問題回報

問題回報、Gmail 改版通報與功能建議，都歡迎到 [GitHub Issues](https://github.com/ivantw829/gmail-share/issues)。回報時請附上 Chrome 版本，以及看到的情況或錯誤訊息。

---

## 技術文件

以下是給開發者與貢獻者的說明。

## 從原始碼建置與測試

需要 Node.js 22.22 以上。

```bash
git clone https://github.com/ivantw829/gmail-share.git
cd gmail-share
npm install
npm run build   # 型別檢查並建置到 dist/
npm test        # 單元測試（Vitest + jsdom）
```

建置後在 `chrome://extensions` 用「載入未封裝項目」選擇 `dist/`。開發時可以用 `npm run dev` 熱更新。

| 指令 | 說明 |
| :--- | :--- |
| `npm run dev` | 開發模式（熱更新） |
| `npm run build` | 型別檢查並建置到 `dist/` |
| `npm test` | 執行單元測試 |
| `npm run test:e2e` | 建置後在真正的 Chrome 裡走完整個流程 |
| `npm run build:site` | 把首頁試玩區打包成 `docs/demo.js` |
| `npm run zip` | 建置並打包成 `release/gmail-share-v版本號.zip` |
| `node scripts/screenshots.mjs` | 重新產生編輯器截圖（要先建置） |
| `node scripts/gen-icons.mjs` | 重新產生擴充功能圖示 |

端對端測試需要本機裝有 Chrome，找不到時用環境變數 `CHROME_PATH` 指定。測試使用全新的暫時設定檔與假的 Gmail 頁面，所有網路請求都會被攔截，不會用到你的帳號。

### 使用教學網站（`docs/`）

`docs/` 是 GitHub Pages 上的[使用教學](https://ivantw829.github.io/gmail-share/)，HTML、CSS 與 `app.js` 都是手寫的。首頁試玩區 `docs/demo.js` 由 `src/site/demo.ts` 打包，直接使用擴充功能的遮蔽與偵測程式，改過 `src/editor/` 的相關檔案後要執行 `npm run build:site`。

## 發布新版本

1. 在 `docs/changelog/index.html` 最上面加上新版本的更新內容，並把「最新」標籤移過去，先提交
2. 執行 `npm version patch`（或 `minor`），manifest 與兩個網頁的版本標籤會自動更新
3. `npm run zip` 產生 `release/gmail-share-v版本號.zip`
4. 推上 GitHub，建立對應的 Release 並附上 zip

## 運作方式

```
Gmail 分頁（content script）                 擴充功能頁（編輯器）
 ├─ 在每封信的標頭注入按鈕                    ├─ 從 storage.session 讀信件資料
 ├─ 擷取主旨、寄件人、收件人、日期、內文        ├─ DOMPurify 清理內文，套主題渲染
 ├─ 請 background 把圖片轉成 data URL          ├─ 反白遮蔽、點黑條取消
 └─ 交給 background 暫存並開啟編輯器          └─ 以 SVG 畫出 2 倍 PNG，長信分頁
background（service worker）：跨網域抓圖並縮小過大的圖片、暫存信件資料、開分頁
```

- **擷取**（`src/content/`）：Gmail 是單頁應用，用 MutationObserver 偵測展開的信件並注入按鈕。內文複製到沒有畫面的文件後，移除「…」展開鈕等雜訊，圖片與背景以 6 個併發請求轉成 data URL
- **渲染**（`src/editor/render.ts`）：DOMPurify 移除 script、style、表單元素，以及 `title`、`data-*` 等會重複原文的屬性。連結只保留外觀，引用區塊加上 `.quoted` 供隱藏。設定變更只切換 class，不重新渲染，所以遮蔽不會消失
- **遮蔽**（`src/editor/redact.ts`）：用 TreeWalker 找出選取範圍內的文字節點與圖片，切割後包成 `.redact` span。文字換成「口」（全形）與 `x`（半形）作為佔位字元，原文存在記憶體的 Map 中。不用空白字元當佔位，是因為行尾空白會懸掛到容器外，讓黑條超出版面
- **定位**（`src/editor/text-index.ts`）：把信件轉成一份邏輯文字，已遮蔽的部分以原始長度計入，所以位置不會因為遮蔽而改變。復原、相同文字與找出個資都用這份位置，不保存會失效的 DOM 節點
- **找出個資**（`src/editor/detect.ts`）：以正規表示式比對，身分證字號與信用卡號另外驗證檢查碼，帳號類則要求前面有說明文字。標示使用 CSS Custom Highlight API，不改動 DOM
- **匯出**（`src/editor/export.ts`、`pages.ts`）：把預覽的 HTML 與主題樣式一起放進 SVG 的 `foreignObject`，再畫到 2 倍大小的畫布，所以 `base.css` 與 `themes/` 不能依賴 `ui.css`。瀏覽器的畫布單邊上限是 16,384 px，超過時由 `planPages` 找出行距切開

## Gmail 改版時最容易壞的地方

所有 Gmail 選擇器都集中在 `src/content/gmail-selectors.ts`，每個欄位可以列多個候選，依序嘗試。

| 欄位 | 目前的選擇器 | 壞掉時的症狀 |
| :--- | :--- | :--- |
| 單封信件容器 | `div.adn` | 按鈕完全不出現 |
| 按鈕位置 | `td.acX`、`td.gH`、`div.gK` | 按鈕不出現 |
| 內文 | `div.a3s` | 按鈕不出現，或提示找不到內文 |
| 主旨 | `h2.hP` | 主旨顯示「（無主旨）」 |
| 寄件人 | `span.gD[email]` | 寄件人空白 |
| 收件人 | `span.hb span.g2[email]` | 沒有「寄給」 |
| 日期 | `span.g3[title]` | 日期空白 |
| 頭像 | `img.ajn` | 改顯示名字首字 |

## 專案結構

```
src/
  content/              Gmail 頁面上的 content script
    gmail-selectors.ts    Gmail DOM 選擇器（改版時只需改這裡）
    extract.ts            擷取信件欄位、把圖片轉成 data URL
    index.ts              偵測開信並注入按鈕
  background/           Service worker：抓圖、縮圖、暫存信件、開啟編輯器
  editor/               編輯器頁面
    render.ts             清理內文並渲染版面
    text-index.ts         邏輯文字與位置對照
    redact.ts             遮蔽、復原與相同文字
    detect.ts             找出個資的規則
    export.ts pages.ts    PNG 匯出與長信分頁
    ui/                   設定、遮蔽與匯出的介面
    styles/ themes/       編輯器介面與三種主題樣式
  site/demo.ts          網站首頁的試玩區
  shared/types.ts       共用型別
tests/                  單元測試
docs/                   GitHub Pages 使用教學網站
scripts/
  e2e.mjs               端對端測試
  screenshots.mjs       產生編輯器截圖
  sync-version.mjs      同步網站的版本標籤
  gen-icons.mjs         用程式產生紙信封圖示
  zip.mjs               打包 Release 用的 zip
```

## 關於這個專案的開發方式

這個專案由 Anthropic 的 Claude 開發，透過 Claude Code 完成。0.1 到 0.2 版使用 **Claude Opus 5.5**（`claude-opus-5-5`），0.3.0 版起的隱私加強、新功能、介面與網站改版使用 **Claude Opus 5.6**（`claude-opus-5-6`）。

- 作者提供的：需求，包括功能、版面風格、遮蔽方式、版本控制與授權
- Claude 完成的：
  - 架構設計與全部程式碼（manifest、content script、service worker、編輯器）
  - 三種主題樣式與介面文字
  - 圖示（用程式繪製，不依賴外部套件）
  - 單元測試，以及在真正的 Chrome 裡載入擴充功能的端對端測試
  - README 與使用教學網站

AI 寫的程式碼一樣可能有錯，Gmail 的頁面結構也隨時可能改變。使用前請自行測試，發現問題歡迎回報或直接修正。

## 授權

[MIT License](LICENSE)。可以自由使用、修改、散布，但請保留授權聲明。本軟體依「現狀」提供，不附任何保證。
