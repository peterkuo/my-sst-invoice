# my-sst-invoice 接手紀錄

## 專案定位與首發狀態

- **Slug / 資料夾**：`my-sst-invoice`（`C:\projects\webApp\my-sst-invoice`）
- **顯示名稱**：MY SST 8%/6% Invoice（繁中：馬來西亞 SST 8%·6% 發票拆算）
- **地區分類**：**(A) 類硬法規／硬格式地區限定 App**，`data-region="MY"`（Malaysia）
- **當前版本**：`v001 · Beta`（`version.js` = `v001`，頁首純文字 `v001 · Beta by TaiOne`）
- **發布狀態**：**已完成本機 `git commit` 並登記 Local 清單，待「GH 發布員」統一單線建倉、推送、啟用 GitHub Pages 與投遞 `directory-queue`（未執行 `gh repo create` 或 `git push`）**

## 硬防線與評審團 2.1 驗收紀錄（2026-12-27）

- `node tools/prepare-preview.mjs`：`v001` 離線單檔 `offline.html` 同步建置通過。
- `node --test tools/verify.mjs`：**22 / 22 PASS**（含 `(A)` 類 `[ms, en]` 語系回退、18 語系 `directory-names.json`、`LAW_META` 與 `reviewDue` 檢查、整數 `sen` 零尾差守恆、`Date.UTC()` 跨 DST 測試、CSV UTF-8 BOM 與公式注入跳脫、`#moreApps`／`#language` 位置檢查、離線白名單與 SW 一致性）。
- `node ../webapp-kit/tools/stability-lint.mjs . --strict`：**0 error(s), 0 warn(s)**。
- `node ../webapp-kit/tools/stability-smoke.mjs .`：**8 / 8 gates PASS**（Headless Edge CDP 隔離上下文，`Browser.setDownloadBehavior: deny`）。
- **獨立唯讀評審團 2.1 雙端實機複驗**：
  - 第 1 輪：84 / 100（發現手機首屏 `#heroCard` 落於折線下、`#toast` 誤放底部、`@media print` 缺 `[hidden]` 保護等 3 項 P1）→ 已全數修繕並重跑硬防線與重拍雙端截圖。
  - 第 2 輪（最終）：**92 / 100（建議放行 GO）**｜**P0 = 0，P1 = 0**｜合規底線 `R105 / R110 / R099 / R127 / R053 / R130` **6 項全 Pass**。
  - 雙端實測數據：`1280×800` `shRatio = 1.04`（範例模式 `1.29`）、`390×844` `<header>` `44px`（`≤ 56px`）、無水平溢位、`shRatio = 1.29`（A4 預覽分頁 `1.11`）、`@media print` 實機探測 `#docScRow[hidden]` 維持 `display: none` 僅印出 `#invoiceSheet`。

## 公開清單 18 語系一句話自然簡介草稿（R040）

| 語系 | 公開顯示名稱（`tools/directory-names.json`） | 一句話自然簡介草稿 |
| --- | --- | --- |
| `en` | MY SST 8% & 6% Invoice (Malaysia) | Calculate Malaysia 8%/6% Service Tax and 10%/5% Sales Tax inclusive or exclusive invoices and print clean A4 breakdowns offline. |
| `zh-TW` | 馬來西亞 SST 8%·6% 發票拆算 | 離線拆算馬來西亞 8%/6% 服務稅與 10%/5% 銷售稅的含稅／未稅發票金額，並直接列印 A4 稅務明細。 |
| `zh-CN` | 马来西亚 SST 8%·6% 发票拆算 | 离线拆算马来西亚 8%/6% 服务税与 10%/5% 销售税的含税/未税发票金额，并直接打印 A4 税务明细。 |
| `ja` | マレーシア SST 8%·6% 請求書計算 | マレーシアのサービス税（8%/6%）と売上税（10%/5%）の税込・税抜をオフラインで逆算し、A4請求書を印刷できます。 |
| `ko` | 말레이시아 SST 8%·6% 인보이스 계산기 | 말레이시아 서비스세(8%/6%)와 판매세(10%/5%)의 포함·별도 금액을 오프라인으로 계산하고 A4 인보이스로 인쇄합니다. |
| `es` | Factura SST 8% y 6% (Malasia) | Calcula facturas con o sin impuesto SST de Malasia (8%/6% servicios y 10%/5% ventas) e imprime hojas A4 sin conexión. |
| `pt` | Fatura SST 8% e 6% (Malásia) | Calcule faturas com ou sem imposto SST da Malásia (8%/6% serviços e 10%/5% vendas) e imprima em A4 offline. |
| `fr` | Facture SST 8% & 6% (Malaisie) | Calculez hors taxes ou TTC la taxe SST de Malaisie (8%/6% services, 10%/5% ventes) et imprimez une facture A4 hors ligne. |
| `de` | MY SST 8% & 6% Rechner (Malaysia) | Berechnen Sie malaysische SST-Rechnungen (8%/6% Service Tax, 10%/5% Sales Tax) inkl./exkl. Steuer offline mit A4-Druck. |
| `it` | Fattura SST 8% e 6% (Malesia) | Calcola fatture con o senza SST della Malesia (8%/6% servizi, 10%/5% vendite) e stampa il riepilogo A4 offline. |
| `ru` | Счёт SST 8% и 6% (Малайзия) | Офлайн-расчёт налогов SST Малайзии (8%/6% на услуги и 10%/5% с продаж) с пересчётом и печатью счёта A4. |
| `tr` | MY SST 8% ve 6% Fatura (Malezya) | Malezya 8%/6% Hizmet Vergisi ve 10%/5% Satış Vergisi dahil/hariç faturalarını çevrimdışı hesaplayın ve A4 yazdırın. |
| `ar` | فاتورة SST 8% و6% (ماليزيا) | احسب فواتير ضريبة SST الماليزية (8%/6% للخدمات و10%/5% للمبيعات) شاملة أو غير شاملة للضريبة واطبعها بصيغة A4 دون إنترنت. |
| `hi` | मलेशिया SST 8%·6% चालान कैलकुलेटर | मलेशिया के 8%/6% सेवा कर और 10%/5% बिक्री कर सहित या रहित चालान ऑफ़लाइन गणना करें और A4 शीट प्रिंट करें। |
| `bn` | মালয়েশিয়া SST 8%·6% ইনভয়েস ক্যালকুলেটর | মালয়েশিয়ার ৮%/৬% সার্ভিস ট্যাক্স ও ১০%/৫% সেলস ট্যাক্সসহ বা ছাড়া ইনভয়েস অফলাইনে হিসাব করুন এবং A4 প্রিন্ট করুন। |
| `id` | Faktur SST 8% & 6% (Malaysia) | Hitung faktur pajak SST Malaysia (8%/6% jasa & 10%/5% penjualan) inklusif/eksklusif dan cetak format A4 secara luring. |
| `vi` | Hóa đơn SST 8% & 6% (Malaysia) | Tính hóa đơn thuế SST Malaysia (8%/6% dịch vụ & 10%/5% bán hàng) gồm hoặc chưa gồm thuế và in A4 ngoại tuyến. |
| `th` | คำนวณใบแจ้งหนี้ SST 8%·6% (มาเลเซีย) | คำนวณใบแจ้งหนี้ภาษี SST มาเลเซีย (บริการ 8%/6% และขาย 10%/5%) ทั้งรวมและไม่รวมภาษี พร้อมพิมพ์ใบแจ้งหนี้ A4 แบบออฟไลน์ |

## 後續轉正式版（摘除 Beta）待辦清單

1. 將 UI 語系由 `[ms, en]` 擴充為完整 18 語系並更新 `verify.mjs`。
2. 順修評審團 2.1 第 2 輪所提 3 項 P2 打磨建議：
   - 手機端 `.breakdown-grid` 欄寬門檻降為 `minmax(88px, 1fr)`，避免 3 格換行而讓金額步進器完整落於首屏。
   - 切換為 `Line Items` 模式時隱藏已停用的 2×2 全域 `.rate-grid`。
   - `.item-sub` 於 `< 440px` 第 2 列改用 `minmax(0, 1fr) auto` 保持刪除鈕方正，並為單筆刪除補上 Toast Undo。
3. 執行 `PERSONA-QA` 黑盒假人驗貨後再摘除 `Beta` 標記。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-27T13:07:08.491Z
- **GitHub 儲存庫**：https://github.com/peterkuo/my-sst-invoice（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/my-sst-invoice/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs my-sst-invoice --sync --queue` 投遞至 `webApps` 待合批收錄。

## v002 同位取代完成紀錄（2026-12-31｜A 軌 `calculator-kit` v1.1.0 L1 換代）

- **當前版本**：`v002 · Beta`（`version.js` = `v002`）
- **架構層級**：**R254 母版 `A+F+G` · L1 純 JSON**（零 L2/L3 模組；`tools/calculator-kit/descriptor.json` 含 27 個 DAG 節點、`tools/oracles/index.json` 含 10 組獨立 Oracle＋`amount`/`fields`/`boundaries` 三類 R230 探針；編譯產出單庫自足 `calc-kit.js` / `calc-descriptor.js`）
- **歷史基準封存**：`origin/main` = `b7281c8`（v001）；`HEAD` 前置 = `ba1d9a6`（`docs/LAW-SPEC.md` `R0-VERIFIED`）。原未提交之 `MY-SST-INVOICE-P1-001` 外掛 IIFE 已由 `calculator-kit` 嚴格解析與統一撤回狀態機根治取代。
- **Parity Matrix 摘要（零功能閹割）**：
  | 功能 / 定案項 | 狀態 | 備註 |
  | --- | --- | --- |
  | Quick Amount（Excl↔Incl，8%/6%/10%/5%/0%） | `preserved` | 全數改由 `descriptor.json` DAG（BigInt `HALF_UP`）計算 |
  | Line Items 混合稅率與數量 × 單價精算 | `improved` | 改採 BigInt `qtyMilli × unitSen / 1000`；單筆刪除補 Toast Undo |
  | 10% F&B 服務費疊加（Base+10% SC 再計 SST） | `preserved` | 僅限 Service Tax 且未免稅；隱藏於 Options 摺疊區 |
  | `MY-SST-INVOICE-P1-001` 非法金額阻斷與禁出零元發票 | `corrected` | 負額／Unicode 負號／空值／超位數／超上限撤回 KPI 與 A4 預覽、停用匯出列印；`0.00` 顯示 KPI 但禁出正式發票；`@media print` 同步阻擋 |
  | A4 列印、千分位一致、DRAFT 徽章、草稿註記 | `improved` | `@media print` 保留 `[hidden]` 防護；`UNIT`/`AMOUNT` 統一千分位；填妥買賣雙方自動隱藏 `DRAFT` |
  | 跨分頁儲存安全（`my-sst-invoice.state` → `.v2`） | `improved` | `createRevisionSafeStorage` 無損遷移、寫回 v1 鏡像支援回退、外部衝突提示與損毀保留 |
  | 50 步 Undo/Redo、公式明細摺疊、雙階複製備援 | `improved` | 皆沿用 `calculator-kit` 共享元件，保留 `[ms, en]` 雙語與 `LAW_META` |
- **驗收證據（全綠）**：
  - `node tools/check-law-spec.mjs my-sst-invoice --require-r0-verified`：**PASS**（`R0-VERIFIED`，0 err / 0 warn）
  - 三方對拍（舊 `calc.js` × 新 `calculator-kit` × 獨立 BigInt Oracle）：**2,530 / 2,530 matched**（5,060 invariants passed，0 regression，0 unresolved）
  - `node --test tools/verify.mjs tools/regression.test.mjs`：**27 / 27 PASS**（含 R245 遷移／回退演練、CSV 跳脫強化、R236 單庫閉包）
  - `node tools/verify-calc-app.mjs my-sst-invoice --require-law-spec --smoke`：**PASS**（10 Oracle、5 R230 探針、`stability-lint --strict` **0 error(s), 0 warn(s)**、`stability-smoke` **8/8 gates**）
  - `cdp-capture.mjs` 5 視窗（1280×800、390×844、844×390、offline、print）：**0 horizontal overflow**；手機 `<header>` `44px`、`#quickAmount` 完整落於首屏（`837px ≤ 844px`）
  - **獨立唯讀評審團 2.1**：第 1 輪 `89 / 100`（1 P1：`.print-blocked-note` 螢幕端硬隱藏）→ 修繕 P1＋P2-1～P2-5＋P3 → 第 2 輪增量複驗 **`94 / 100 · GO`**（0 P0 / 0 P1 / 0 未解 P2；R105/R110/R099/R127/R053/R130/R203 全 Pass）。
- **跨專案共通規範提案**：`R278`（`mutation-test.mjs` M14 動態挑選現有 R230 探針）、`R279`（`checkLawReviewDue` 明確規範 `>` vs `>=`）。
- **後續轉正提醒**：摘除 `Beta` 前仍須補齊 18 語系 UI 與 `PERSONA-QA`；並留意跨年法規查核日 `reviewDue: 2027-01-01`（換代未自動順延）。
- **發布狀態**：已完成 `v002` `git commit & push origin main` 並透過 `publish-app.mjs my-sst-invoice --sync --queue` 投遞 `directory-queue`（`regional-inventory.json` 屬 `webapp-kit` 共用庫，本對話依禁區不更動，待統籌窗口同步標記）。
