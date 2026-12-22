// 假的 Gmail 頁面，只保留擷取時用到的結構。信件內容、人名與號碼都是虛構的。
const HOST = 'https://ci3.googleusercontent.com';

export const demoBody = `
  <p>美玲您好，</p>
  <p>感謝上週撥空開會。依照會議結論，我們整理了 2027 年度的合作方案，<b>總報價為新台幣 480,000 元</b>（含稅），付款條件為簽約後 30 天內支付 50%。</p>
  <p>聯絡窗口：王小明，手機 0900-000-123，辦公室地址台北市中正區範例路 100 號 5 樓。</p>
  <table style="border-collapse:collapse;margin:0 0 1em" cellpadding="8">
    <tr><th align="left" style="border:1px solid #bbb;width:300px">項目</th><th align="left" style="border:1px solid #bbb;width:200px">金額</th></tr>
    <tr><td style="border:1px solid #bbb">顧問服務</td><td style="border:1px solid #bbb">320,000 元</td></tr>
    <tr><td style="border:1px solid #bbb">教育訓練</td><td style="border:1px solid #bbb">160,000 元</td></tr>
  </table>
  <p>詳細資料請見 <a href="https://example.com/proposal" title="https://example.com/proposal" data-saferedirecturl="https://www.google.com/url?q=https://example.com/proposal">https://example.com/proposal</a>，有問題歡迎隨時與我聯絡。</p>
  <p>王小明 敬上</p>`;

export const testBody = `${demoBody}
  <p><img id="big" src="${HOST}/big.png" width="400"></p>
  <div style="background-image:url(${HOST}/bg.png);width:200px;height:60px">背景圖</div>
  <img src="${HOST}/broken.png">
  <img src="${HOST}/pixel.png" width="1" height="1">
  <div class="gmail_quote"><blockquote>舊信內容，電話 0911-222-333</blockquote></div>
  <p id="last">最後一段機密文字</p>`;

export const gmailPage = (body, { subject = '關於 2027 年度合作方案與報價確認' } = {}) => `<!doctype html>
<html><head><meta charset="utf-8"><title>Gmail</title></head><body>
  <h2 class="hP">${subject}</h2>
  <div class="adn"><table><tr>
    <td><img class="ajn" src="${HOST}/avatar.png" width="40"><span class="gD" email="ming.wang@example.com" name="王小明">王小明</span>
      <span class="hb">寄給 <span class="g2" email="meiling@example.org" name="陳美玲">我</span>、<span class="g2" email="alex@example.org" name="Alex Lin">Alex</span></span></td>
    <td class="gH"><span class="g3" title="2026年12月15日 週二 下午2:30">12月15日</span></td>
    <td class="gH acX"></td></tr></table>
    <div class="a3s">${body}<div class="yj6qo">…</div></div>
  </div></body></html>`;
