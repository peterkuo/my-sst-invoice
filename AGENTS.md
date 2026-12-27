# my-sst-invoice 專案規則

此為獨立的 GitHub Pages Web App。先讀全域指示指定的共用庫，或相鄰的 ../webapp-kit/AGENTS.md 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案的具體例外優先。用繁體中文溝通。

- 每次施工先依共用開工流程檢查規範更新。已登記時從共用庫執行 `node tools/audit.mjs changes my-sst-invoice`，核對收件匣和適用範圍。無可靠基準時重讀完整原文。再按固定順序查本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（**必先完整讀完第一層「願景／憲法／真人原話」與第二層「給人看的技術真相」，絕不擅改真人原話與憲法**）、`docs/RIGHTS.md` 和 Git 工作區；預設嚴格隔離不讀其他專案。保留既有修改。討論定案、出現隱性技術取捨、解坑或換題時依共用庫 `docs/KNOWLEDGE.md` 自動記錄重點並定期壓縮；使用者說「`收尾`」時依共用庫標準收尾 SOP 一次完成交接、知識更新、未提交盤點、釋鎖與共通規範建議。
- 只有本產品負責窗口可依授權改本產品。完成修訂與測試後，第一次預覽前執行 `node tools/prepare-preview.mjs`，再跑 `node --test tools/verify.mjs`、`node ../webapp-kit/tools/stability-lint.mjs . --strict` 與 `node ../webapp-kit/tools/stability-smoke.mjs .`。

## 本專案特有規範（(A) 類硬法規地區限定）

- **地區分類**：**(A) 類硬法規地區限定 App**，ISO 3166-1 alpha-2 `data-region="MY"`（Malaysia，馬來西亞 SST Sales & Service Tax）。
- **語言策略（R127）**：`Beta` 期採雙語 `[ms, en]`（首選不支援時一律回退 `en`），`#language` 收折於「？」彈窗頂端，嚴禁置於 `<header>`；**摘除 `Beta` 轉正式版前必補齊全 18 語系 UI**（`tools/directory-names.json` 已先備齊全部 18 語系名稱）。
- **法規常數與免責（R130）**：`calc.js` 導出 `LAW_META`（`region: 'MY'`、`taxYear: '2025-2026'`、`effectiveFrom: '2024-03-01'`、`reviewDue: '2027-01-01'`、RMCD 權責機關與官方網址）；跨過 `reviewDue` 顯示低調黃色警示條並保持開放試算；結果區與「？」彈窗必齊備免責三要素。
- **計算不變量**：金額全程採整數 `sen`（1 MYR = 100 sen）計算並保證 `baseSen + serviceChargeSen + sstSen === totalSen` 零尾差；日期到期日採用 `Date.UTC()` 免疫 DST；CSV 匯出須帶 UTF-8 BOM `\uFEFF` 並防公式注入（R190）。
