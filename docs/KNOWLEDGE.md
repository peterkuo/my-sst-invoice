# my-sst-invoice 專案知識庫

> 最後壓縮日期：2026-12-31
> 本檔為 `my-sst-invoice` 專案專屬知識（純標準 Markdown、隨專案 Git 保存；壓縮後維持精簡 ≤ 150 行）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- 為馬來西亞中小企業、接案者與餐飲／零售端提供完全離線、零尾差的 SST（Service Tax 8%/6% 與 Sales Tax 10%/5%）含稅／未稅發票拆算與 A4 稅務發票直印工具。

### 🏛️ 不可動憲法原則
- **雙軌法規精算守恆**：所有金額全程以整數 `sen`（1 MYR = 100 sen）計算，反向抽稅採 `taxableSen = Math.round(totalSen * 10000 / (10000 + rateBps)); sstSen = totalSen - taxableSen` 嚴格保證 `baseSen + serviceChargeSen + sstSen === totalSen` 零尾差；日期到期推算採用 `Date.UTC()` 免疫 DST。
- **(A) 類合規底線**：`index.html` 標記 `data-region="MY"`、`calc.js` 導出 `LAW_META`（跨過 `reviewDue` 亮低調黃條但保持開放試算）、結果區與「？」雙錨點齊備免責三要素；Beta 期採 `[ms, en]` 且 `#language` 與 `#share` 均收進「？」彈窗頂端，`#moreApps` 只放「？」底部。
- **最高原則（2026-12-27）**：出廠前必須在 AI 內部完成「硬防線全綠 ⇄ 獨立唯讀評審團 2.1 雙端截圖實檢 ≥ 90 分且零 P0/P1」閉環，才交給 GH 發布員與使用者。

### 🗣️ 真人關鍵原話摘錄
- `2026-12-27`：「真人比評審團更貴。減少真人的介入」

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

- **2026-12-27｜為什麼 `Beta` 期先做 `[ms, en]` 雙語、正式版才補 18 語？**｜依 `(A)` 類硬法規豁免，馬來西亞實務主語言為馬來文與英文，先做雙語可節省迭代期維護成本；但公開目錄 `tools/directory-names.json` 與 `HANDOFF.md` 簡介已先備齊 18 語，未來摘除 `Beta` 轉正前必須補齊全 18 語 UI 以服務外籍居民與商務客。
- **2026-12-27｜為什麼 10% F&B 服務費設為預設關閉的獨立開關？**｜依 RMCD 實務，餐廳若加收 10% Service Charge，6% Service Tax 是計在「餐點原價 + 10% 服務費」之上（即總稅負約 16.6%）；但一般服務業與未收服務費店家不適用，故預設關閉並收進「Options」摺疊區以守住 80/20 主頁克制。

## ⭐ 第三層：核心決策與踩坑解法

### 關鍵決策（為何這樣做）
- **2026-12-31｜A 軌同位取代改採純 L1 `calculator-kit`（`A+F+G`）並保留 `reviewDue: 2027-01-01`**｜單筆核心公式全數宣告於 `tools/calculator-kit/descriptor.json`，多品項由 `calc.js` 逐列呼叫 `kitEngine.evaluate` 並以 BigInt 匯總；依遷移 SOP 不在換代期間順延 `reviewDue`，並保留原 `>=` 到期語意以相容既有 `verify.mjs`（已另投 `R279` 提案）。
- **2026-12-31｜`MY-SST-INVOICE-P1-001` 採雙層防線：非法值全面撤回、零元 `0.00` 禁出正式發票**｜`#quickAmount` 改為 `type="text" inputmode="decimal"` 保留原字串（防止瀏覽器靜默清空負號或 `−`）；非法輸入隱藏 `#heroCard` 與 `#invoiceSheet` 並停用匯出／列印／步進鈕；合法 `0.00` 保留 KPI 讀數但隱藏 `#invoiceSheet` 並停用正式發票輸出；`@media print` 同步以 `#printBlockedNote` 阻斷。
- **2026-12-27｜Quick Amount ＋ Line Items 雙輸入模式共用單一結果卡與 A4 預覽**｜既讓 80% 單筆快速反推 1 秒完成，也支援多品項混合稅率（如 8% 顧問費＋6% 餐飲）並於 `Incl. → Excl.` 模式下將 A4 單價自動對齊未稅單價，避免帳面 `數量 × 單價 ≠ 小計` 矛盾。

### 踩坑與解法（防重踩）
- **2026-12-31｜`style.css` 螢幕端硬藏 `.print-blocked-note` 會導致手機零元切至 `A4 Sheet` 分頁全空**｜應統一由 `[hidden]` 控制螢幕與列印顯示（螢幕採柔和虛線空態卡、列印採紅框警語），避免 `#heroCard` 於分頁隱藏時失去阻斷說明。
- **2026-12-31｜`tools/verify.mjs` 舊 CSV 斷言檢查引號包覆（`"'=CMD()"`），與 `formatCsvCell` 僅含逗號／引號才包覆不同**｜保留文字欄強制雙引號與前導空白／控制字元跳脫，數值欄改走 `CK.formatCsvCell({ kind: 'validated-number' })` 雙軌輸出，兼顧試算表加總與舊測試相容。
- **2026-12-31｜`mutation-test.mjs` M14 寫死移除 `r230Probes.inverses`**｜不含 `B` 逆向求解之 L1 App 會誤報 `SURVIVED`（已投遞 `R278` 提案至共通規範）。
- **2026-12-31｜`createRevisionSafeStorage` 的 `transformV1ToV2` 展開順序不可覆寫 `schemaVersion: 2`**｜應寫 `{ ...v1, schemaVersion: 2 }`（而非 `{ schemaVersion: 2, ...v1 }`），避免回退後帶 `schemaVersion: 1` 的 v1 紀錄被誤判為 `unmigratable-v1-preserved`。
- **2026-12-27｜`R161` 將 `[hidden]` 限縮到 `@media screen` 後，列印表內 `[hidden]` 列可能洩漏 `[promote:family]`**｜當 `.inv-tot-row` 使用 `display: flex` 且 `[hidden]` 只包在 `@media screen` 內時，`@media print` 會把 `#docScRow[hidden]` 印出 `RM 0.00`；解法是在 `@media print` 同步補上 `[hidden] { display: none !important; }`（只限縮無 `hidden` 的 `.panel.preview-panel { display: block !important; }`）。
- **2026-12-27｜`tools/directory-names.json` 禁用 `/` 斜線**｜`8%/6%` 會被 `validateDirectoryNames` 擋下，改用 `8% & 6%` 或 `8%·6%` 即可通過。
- **2026-12-27｜手機 `<header>` 防撐高與首屏結果置頂**｜`390×844` 下把 `.right-col` 用 `order: -1`（僅於 Tab 1）置於表單上方並設 `4` 欄單行預設額度，讓首屏打開立刻看見 `RM 1,080.00` 且頂列維持 `44px`。

### 🚫 故意不做／已否決方案
- **2026-12-27｜不做 MyInvois LHDN 電子發票 API / XML 連線**｜本工具定位為零上傳離線 SST 試算與 A4 拆算單據，不連線政府系統亦不蒐集任何營業人機敏資料。

## 📥 第四層：近期討論收件區（待壓縮）

（目前無未整理事項）
