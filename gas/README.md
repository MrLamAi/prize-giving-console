# 以 Google Apps Script 部署(推薦的簡易方案)

**[English below ↓](#english)**

免費 Google 寄存,支援多裝置即時同步。約 10 分鐘,無需命令列,除 Google
帳戶外不需任何帳戶。系統首頁 (index.html) 亦有相同步驟連「複製」按鈕。

## 步驟

1. 前往 **[script.google.com](https://script.google.com)** → **新增專案**。
2. 在編輯器中,全選 `Code.gs` 內容,以本倉庫的 **`gas/Code.gs`** 全文取代。
   在檔案頂部修改此行,設定你自己的管理密碼:
   ```js
   var ADMIN_CODE = 'change-me';
   ```
3. 按檔案旁的 **+** → **HTML** → 命名為 **`Console`**(必須一字不差)→
   刪除範本內容,貼上本倉庫的 **`console.html`** 全文。
4. **部署 → 新增部署作業 → ⚙ 網頁應用程式**
   - *執行身分:* **我**
   - *誰可以存取:* **所有人**
   - 按**部署**並授權(Google 會顯示「未經驗證的應用程式」畫面——
     按**進階 → 前往…(不安全)**;這是你自己的指令碼),
     然後複製**網頁應用程式網址**(以 `/exec` 結尾)。
5. 開啟系統首頁 → **Google Apps Script** 面板 → 貼上網址 →
   **測試連線** → **上載活動**。系統會要求輸入步驟 2 設定的管理密碼。
6. **該網址就是你的 console。** 分享給典禮團隊;所有裝置會自動跟隨總控
   (約 5 秒輪詢一次)。

首次上載後,你的 Google Drive 會出現名為 **"Prize-Giving Console DB"** 的
試算表——那就是資料庫,可隨時開啟查看或備份。

明年重用:直接在系統首頁上載新活動,毋須重新部署。
若日後修改了 Code.gs 或 Console,請用**部署 → 管理部署作業 → ✏ 編輯 →
新版本**,同一網址便會提供新程式碼。

---

# English

Free Google hosting with full multi-device live sync. About 10 minutes, no
command line, no accounts other than a Google account. The starter page
(index.html) shows these same steps with copy buttons.

## Steps

1. Go to **[script.google.com](https://script.google.com)** → **New project**.
2. In the editor, select everything in `Code.gs` and replace it with the whole
   of **`gas/Code.gs`** from this repository.
   Near the top, change the one marked line — pick your own admin code:
   ```js
   var ADMIN_CODE = 'change-me';
   ```
3. Press **+** next to *Files* → **HTML** → name it exactly **`Console`** →
   delete its template content and paste the whole of **`console.html`** from
   this repository.
4. **Deploy → New deployment → ⚙ Web app**
   - *Execute as:* **Me**
   - *Who has access:* **Anyone**
   - Press **Deploy**, authorise the app (Google shows an "unverified app"
     screen — press **Advanced → Go to … (unsafe)**; it is your own script),
     and copy the **Web app URL** (ends in `/exec`).
5. Open the starter page → **Google Apps Script** panel → paste the URL →
   **Test connection** → **Upload event**. Enter the admin code you set in
   step 2 when asked.
6. **The Web app URL is your console.** Share it with your ceremony team; every
   device follows the coordinator live (about a 5-second poll).

A Google Spreadsheet named **"Prize-Giving Console DB"** appears in your Drive
on first upload — that is your database. Open it to inspect or back it up.

Updating next year: upload a new event from the starter — no redeploy needed.
If you later edit Code.gs or Console, use **Deploy → Manage deployments →
✏ Edit → New version** so the same URL serves the new code.
