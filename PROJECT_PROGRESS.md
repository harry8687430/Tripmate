# 旅伴 Tripmate（原 Family Trip Planner）專案進度

> 產品對外顯示名稱為 **旅伴 Tripmate**（原 Family Trip Planner）。本文件依據 `SPEC.md`、`AGENTS.md`、`PROJECT_BRIEF.md`、`README.md` 與 `CLAUDE.md` 整理。
>
> **文件層級盤點，不代表已讀取程式碼、資料庫或設定，也不代表功能已實際測試或確認可運作。** 區分「已定案規格」與「待實作／待確認項目」，不將尚未開發的規格寫成已完成。

## 產品目標

Family Trip Planner 希望協助一個家庭把分散在訊息、連結與成員腦中的旅遊想法，整理成可討論、可確認、實用且互相可接受的行程。

第一個實際情境是家人規劃預定於 2027 年 3 月底／4 月初的廣島旅遊。驗證重點不是功能數量，而是一個家庭能否順利共同完成：

- 建立旅程與邀請成員。
- 設定個人通例偏好。
- 設定本次旅程例外與期望。
- 收集想法與外部連結。
- 排列每日行程。
- 管理文件與簡易預算。
- 使用 AI 建議並由人確認最終決定。

主要合作原則是私密優先、低摩擦、容易使用，且對長輩友善。

## 目前文件可證實的 MVP 範圍

以下為**早期 MVP 基線**（部分基礎設施與認證／AI 規格已由 `SPEC.md` v1.0 取代，見下方定案項目）：

- 旅程概覽與共享共識。
- 旅程建立及邀請碼加入（早期 MVP 基線；`SPEC.md` v1.0 已升級為 Google OAuth 2.0 + 邀請碼雙層防護）。
- 個人 profile問卷：
  - walking target
  - 食物偏好
  -住宿風格
  -交通風格
  -預算層級
  -無障礙需求
- 本次旅程問卷：
  - 日期區間
  - 每位成員的全程預算區間
  - 每日步行量
  -旅遊目的
  -明確例外
  -彈性
  -表態或不表態的妥協意願
- 三態問卷約束：`neutral`、`avoid`、`unacceptable`（早期基線；`SPEC.md` v1.1 改為 `yes`／`no`／`any`，`no` 含過敏只作提醒，程式碼待遷移）。
- 支援各分類內可重複新增的自訂項目。
- 想法收集及外部連結。
- 每日行程項目。
- 文件上傳／參考儲存（`SPEC.md` v1.0 新增 `visibility` 雙軌權限：`private` / `trip_shared`）。
- 簡易預算追蹤。
- Mock、Ollama 或伺服器端 Claude AI規劃（早期 MVP 基線；`SPEC.md` v1.0 新增 `gemini` 作為雲端預設選項）。
- PWA 安裝與 responsive 行動介面。
- Traditional Chinese／English UI skeleton。
- 系統／淺色／深色主題。
- JSON／Markdown 匯出。
- 旅程刪除 API surface。

- **文件層級已定案（私人雲端部署規格，見 `SPEC.md`）**：
  - 運算平台定案為 Google Cloud Run（`max-instances=1`、`min-instances=0`）。
  - 資料庫複寫定案為 SQLite + Litestream 複寫至 Cloudflare R2 Private Bucket。
  - 檔案儲存定案為 `StorageBackend` 抽象（`LocalStorage` / `R2Storage` + 短時效 Presigned URL 或串流代理）。
  - 認證授權定案為 Google OAuth 2.0 / OIDC（Cookie Session，本機保留 `DEV_MOCK_AUTH`）+ 旅程邀請碼（`owner` / `member`）。
  - 文件權限雙軌制定案為 `documents.visibility`（`private` / `trip_shared`），後端預設 `private`、前端上傳後確認視窗預設選中共享。
  - AI Provider 新增 `gemini`（Google AI Studio Paid Tier）為雲端預設選項。
- **待確認／待實作**：上述雲端化規格目前僅於文件拍板定案，**尚未於程式碼與部署設定中實作或驗證**；既有 MVP 項目的測試與端到端可用性亦需檢查原始碼後確認。

## 文件可支持的技術現況

文件將目前技術形態描述為：

- 前端：`web/` 中的 React、TypeScript、Vite。
- 後端：`server/app.py` 中的 FastAPI。
- 本機執行：repository root 的 Docker Compose。
- Docker 映像應在 Node 階段建置前端，再啟動後端。
- 資料：本機 SQLite 與上傳檔案放在掛載到 container 的 `./data`（雲端定案為 SQLite + Litestream 複寫至 Cloudflare R2 與 `R2Storage`，待實作）。
- PWA：透過 Vite PWA plugin 提供安裝與應用 shell 快取方向。
- AI：Mock、Ollama、Claude（既有）與 Gemini（`SPEC.md` v1.0 定案，待實作）的 server-side provider abstraction。
- 儲存與 provider 應保留可替換介面。
- 靜態前端由後端從 `/app/static`提供。

文件也描述預期本機入口：

- 應用：<http://localhost:8080>
- 健康檢查：<http://localhost:8080/api/health>
- Docker啟動：`docker compose up --build`

**待確認：** 實際畫面、API、資料表、測試、建置產物與執行狀態尚未驗證。

## 已確認的產品決策

- PWA first，不從原生 App rewrite 開始。
- 個人 profile 是跨旅程通例；旅程問卷例外優先於通例且不應改寫長期 profile。
- 三態約束與自訂項目規則須保留在儲存、匯出、AI prompt 與 UI。
- AI 衝突處理必須列出討論事項與替代方案，不得假定成員妥協意願。
- Provider key 不可送到瀏覽器。
- MVP online-first，不宣稱完整離線編輯。
- 使用 Google OAuth 2.0 / OIDC + 旅程邀請碼雙層防護（取代早期僅邀請碼之 MVP 基線）；實際 email magic link 延後。
- 家人資料與 `data/` 不納入公開倉庫。
- 產品預計以 MIT license 開源。
- 未來可能以 Capacitor 封裝；先維持核心流程與資料模型可移植。
- `user-entered`名稱、備註、日記與文件內容保持不變，只翻譯介面字串。
- **AI 資料存取與向量資料庫決策**：單一家庭、單趟旅程規模不導入向量資料庫／RAG，維持以 SQLite 進行確定性合併、交集與衝突預檢（`server/app.py` 的 `plan_brief` / `_collect_group_summary`）再送入 LLM；未來若有跨多趟歷史旅程或大量長篇檔案搜尋需求，再優先評估 SQLite FTS5 或 `sqlite-vec`。

## AI 後端前處理盤點（已修正 vs 待補齊）

- **已修正（`server/app.py`）**：
  - `plan_brief` 已改為只納入未婉拒（`participation_status != "declined"`）的成員，並改用 `date_analysis`（含 `companion_links` 傳遞後的 `effective_unavailable` 與 `best_dates`）。
  - 新增 `_collect_group_summary` 預先計算群組硬限制／硬需求、步數上限交集、預算交集與衝突預檢、天數偏好差異。
  - `plan_brief` 納入文件摘要時強制過濾只取 `visibility == "trip_shared"`，避免 `private` 文件透過共享的 `ai_runs` 結果外洩。
- **待補齊（後續實作）**：
  - `documents.summary` 目前僅有佔位文字，尚未實作 PDF 抽字／多模態摘要管線。
  - `ideas.url` 尚未實作後端抓取代標題與摘要（須含 SSRF 防護）。
  - AI 規劃輸出尚未改為 Structured Outputs（JSON Schema）以直接匯入 `days` / `budgets`。

## 已知限制與延期項目

### MVP 已知限制（含早期基線註記）

- 即時團體協作、衝突合併與離線編輯尚未完成規劃；文件只要求離線 shell快取。
- **認證現況與目標**：早期 MVP 基線為僅使用低摩擦 invitation-code 工作流；`SPEC.md` v1.0 已定案改為 Google OAuth 2.0 + 邀請碼雙層防護（程式碼待實作）。
- 真正電子郵件 magic link需要 email delivery provider。
- AI 只能建議；航班、旅館、價格與交通需人工核實。
- **資料儲存現況與目標**：早期 MVP 基線為本機 SQLite／`./data`；`SPEC.md` v1.0 已定案私人雲端使用 SQLite + Litestream + Cloudflare R2 Private Bucket（程式碼待實作）。
- 家人同時操作、可靠雲端共享、備份與監控層級須在私人雲端部署實作後驗證。

### 明確延期項目

- 自動訂票、付款。
- 即時交通 API。
- Embedded maps。
-複雜費用分攤（`SPEC.md` v1.1 已排程於第 ⑥ 階段）。
- Push notifications。
- 公開旅程或社群旅遊內容。
- 訂閱制／計費功能。
- 完整離線編輯。
- 複雜照片、日記、expense splitting 或匯率模組，除非依實際家人需求單獨增加。
- Public templates 或 community content，直到私人協作與隱私／審核規則可靠。

### 中長期方向

- 先完成 Google Cloud Run（`max-instances=1`、`min-instances=0`）私人雲端部署與家族實際驗證，再進行開源整理（取代早期「小型 cloud VM」方向）。
- 完善 HTTPS、Litestream 還原演練文件、健康檢查與基本錯誤紀錄。
- 只有在並行寫入超出單一實例負載時，才評估從 SQLite／Litestream 升級 PostgreSQL。
- 衝突安全離線檢視，之後再設計離線編輯與同步。
- 使用 MIT license 發佈、附 setup 文件與 sanitized demo data。
- Capacitor Android／iOS 包裝；完成 store privacy、account deletion、權限與審核需求。
- 支援帳號管理、多旅程、較完整角色／權限與外部家人以外的使用者流程。
- AI usage accounting、provider quota、model selection 與 privacy controls。
- 將自動 booking/payment視為高風險獨立整合，不應視為 AI 建議的自然延伸。

## 「待確認」清單

由於本盤點刻意不讀程式碼、資料庫、設定或 generated/vendor 內容，以下事項均需後續由維護者確認：

- 前端實際路由、元件、狀態管理與視圖完整度。
- 後端實際 API、資料欄位、驗證、權限及錯誤處理。
- SQLite資料表、migration、資料備份與上傳儲存實作。
- 邀請碼加入、成員 ownership、旅程刪除與匯出的實際流程。
- JSON／Markdown export 的版本、欄位與讀取格式。
- AI provider 實作、prompt、fallback、timeout、回傳解析與失敗處理。
- Ollama實際端點、模型與參數是否與文件描述一致。
- PWA Service Worker、快取範圍、安裝資產與離線行為。
- 系統是否已有自動化測試、健康檢查、日誌、備份或監控。
- 現有 Docker／WSL 開發環境是否能照文件順利啟動。
- 是否已有私人資料、demo資料或本機設定未列入公開清理範圍。
- 文件是否與實際分支最新狀態完全一致。

## 目前 Demo 可體驗模組盤點

目前本機 Demo（含模擬登入與前端原型）涵蓋以下 7 個可體驗模組，實際串接狀態如下：

1. **登入與加入旅程**：目前為「模擬 Google 登入」（`DEV_MOCK_AUTH` 概念，提供一鍵模擬不同家庭角色登入並簽發 Cookie Session）+ 建立旅程／邀請碼加入；正式 Google OAuth 2.0 / OIDC 待實作。
2. **旅程總覽（Overview）**：顯示成員、想法、行程日、預算統計與一鍵「請 AI 整理」（目前未連外部 AI 時回傳示範整理結果）。
3. **家人偏好（Preferences）**：已區分「個人平常習慣（`user_profiles`）」與「本次旅程例外（`trip_questionnaires`）」，支援三態約束（硬限制／軟條件／無特殊要求）與不可配合日期。
4. **一起規劃（Plan together）**：**純前端 UI 示範，尚未接後端**（展示「篩選候選景點 → 家人評分 → 決定住宿 → 產生草案與微調」4 步驟引導流程）。`SPEC.md` v1.1 已定案以「領隊定框架 → AI 初版 → 分歧處投票／抽籤 → AI 排細節 → 領隊對話微調」取代。
5. **靈感收集（Ideas）**：已可收集景點、餐廳、住宿連結與備註。
6. **確認行程（Itinerary）**：整理並檢視已定案的每日行程（日期、標題、項目）。
7. **文件整理（Documents）& 簡易預算（Budget）**：文件支援 PDF／圖片上傳與私密／共享概念（本機目前使用 `LocalStorage` 實作預設 `private` + 上傳後彈窗確認共享；實作上雲時須對齊 `SPEC.md` 的 R2 Private Bucket + Presigned URL / 串流代理）；簡易預算提供大項預估紀錄與總額，不含複雜分帳。

## 建議下一步實作與工作優先序

優先序調整為**先專注把私人雲端部署跑起來**，讓家庭成員能安全使用，開源整理延後：

1. **AI Provider 新增 Google AI Studio（`gemini`）**（待實作）
   - 在現有 AI 抽象層加入 `gemini` provider（如 `gemini-3.5-flash-lite` / `gemini-3.8-flash`），透過 `GEMINI_API_KEY` 於伺服器端呼叫，並確認失敗時不影響既有行程檢視與編輯。

2. **儲存抽象層 `StorageBackend` 與 Cloudflare R2 整合**（待實作）
   - 實作 `LocalStorage`（`./data`）與 `R2Storage`（S3-compatible API，`uploads/` 前綴），禁止 R2 Public Access。
   - 實作權限驗證後發放短時效 Presigned URL（例如 5 分鐘）或串流代理、副檔名白名單（`.pdf`, `.jpg`, `.jpeg`, `.png`, `.webp`）、單檔大小上限、隨機 `storage_key` 與刪除旅程連動清理 R2 檔案。

3. **敏感文件權限雙軌制（`documents.visibility`）與上傳確認 UX**（待實作）
   - 資料表新增 `visibility`（`private` / `trip_shared`），後端寫入預設 `private`，查詢嚴格過濾權限（`private` 僅 `uploader_id` 與 `owner` 可見）。
   - 前端上傳完成當下跳出確認視窗（預設選中「接受（共享給家人）」），呼叫 `PATCH /api/trips/{trip_id}/documents/{doc_id}` 更新，並支援列表中切換。

4. **雙層認證與授權（Google OAuth + 邀請碼）**（待實作）
   - 實作 Google OAuth 2.0 / OIDC 登入與 `HttpOnly` / `Secure` / `SameSite=Lax` Cookie Session，保留本機 `DEV_MOCK_AUTH`。
   - 強化所有 API 的 `trip_members` 成員驗證與 `owner` / `member` 角色權限控管。

5. **Litestream + Cloud Run 私人雲端部署腳本與上線驗證**（待實作）
   - 撰寫整合 Litestream（R2 `litestream/` 前綴複寫與啟動還原）的容器啟動腳本與 Cloud Run 部署設定（`max-instances=1`、`min-instances=0`），完成 Secret Manager 注入與端到端 smoke test。

6. **驗證核心商業邏輯與長輩手機工作流**
   - 確認三態 `yes`／`no`／`any`（SPEC v1.1）在 UI、儲存與匯出一致並完成舊值遷移，旅程例外不覆寫個人通例，且 AI 衝突以投票選項呈現、不替成員決定妥協。

7. **SPEC v1.1 新功能（雲端上線後依序）**
   - ② 訂票文件 AI 擷取並轉為行程固定錨點 → ③ 簡化 5 題問卷＋投票／抽籤＋代理成員 → ④ 跟團等級結構化行程＋AI 修改提案與版本 → ⑤ 今日模式＋離線唯讀＋唯讀分享連結 → ⑥ 記帳分帳。

8. **開源整理與後續模組（延後）**
   - 待私人雲端穩定供廣島旅行規劃使用後，再進行去敏感化、MIT 開源發布與依家庭實際需求評估的新功能。

## GitHub 協作建議

準備公開或邀請家人協作時：

- 讓[系統規格書](SPEC.md)、[架構盤點](ARCHITECTURE.md)與此進度文件成為版本化文件入口。
- 保留 [README](README.md) 作為執行與設定入口，[PROJECT_BRIEF](PROJECT_BRIEF.md) 作為產品決策來源，[AGENTS](AGENTS.md) 作為維護規則。
- 公開前另做一輪程式碼、`data/`、設定檔與 generated/vendor 內容盤點。
- 變更後更新本文的「已確認／待確認」區塊；不要把描述錯寫成已測試通過。
- 功能討論應以產品需求與實際家庭反饋為優先，不在 MVP 提前實作長期商業或社群功能。
