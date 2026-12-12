# Family Trip Planner 專案進度

> 本文件只依據 `AGENTS.md`、`PROJECT_BRIEF.md`、`README.md` 與 `CLAUDE.md`整理。
>
> **文件層級盤點，不代表已讀取程式碼、資料庫或設定，也不代表功能已實際測試或確認可運作。** 尚無法由文件判定的事項標示為「待確認」。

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

以下範圍來自四份文件的一致描述：

- 旅程概覽與共享共識。
- 旅程建立及邀請碼加入。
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
- 三態問卷約束：`neutral`、`avoid`、`unacceptable`。
- 支援各分類內可重複新增的自訂項目。
- 想法收集及外部連結。
- 每日行程項目。
- 文件上傳／參考儲存。
- 簡易預算追蹤。
- Mock、Ollama 或伺服器端 Claude AI規劮。
- PWA 安裝與 responsive 行動介面。
- Traditional Chinese／English UI skeleton。
- 系統／淺色／深色主題。
- JSON／Markdown 匯出。
- 旅程刪除 API surface。

**待確認：** 上述項目是否都已完成、接上畫面、具備完整測試或可供單一家庭端到端使用，需檢查原始碼與執行環境後確認。

## 文件可支持的技術現況

文件將目前技術形態描述為：

- 前端：`web/` 中的 React、TypeScript、Vite。
- 後端：`server/app.py` 中的 FastAPI。
- 本機執行：repository root 的 Docker Compose。
- Docker 映像應在 Node 階段建置前端，再啟動後端。
- 資料：SQLite 與上傳檔案放在掛載到 container 的 `./data`。
- PWA：透過 Vite PWA plugin 提供安裝與應用 shell 快取方向。
- AI：Mock、Ollama、Claude 的 server-side provider abstraction。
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
- 使用 invitation code；實際 email magic link 延後。
- 家人資料與 `data/` 不納入公開倉庫。
- 產品預計以 MIT license 開源。
- 未來可能以 Capacitor 封裝；先維持核心流程與資料模型可移植。
- `user-entered`名稱、備註、日記與文件內容保持不變，只翻譯介面字串。

## 已知限制與延期項目

### MVP 已知限制

- 即時團體協作、衝突合併與離線編輯尚未完成規劃；文件只要求離線 shell快取。
- 認證目前是低摩擦 invitation-code 工作流。
- 真正電子郵件 magic link需要 email delivery provider。
- AI 只能建議；航班、旅館、價格與交通需人工核實。
- 目前資料以 SQLite／本機檔案儲存為 MVP 方向。
- 家人同時操作、可靠雲端共享、備份與監控層級須再確認。

### 明確延期項目

- 自動訂票、付款。
- 即時交通 API。
- Embedded maps。
-複雜費用分攤。
- Push notifications。
- 公開旅程或社群旅遊內容。
- 訂閱制／計費功能。
- 完整離線編輯。
- 複雜照片、日記、expense splitting 或匯率模組，除非依實際家人需求單獨增加。
- Public templates 或 community content，直到私人協作與隱私／審核規則可靠。

### 中長期方向

- 部署同一 container 到可靠 shared URL。
- HTTPS、排程備份、restore 文件、健康檢查與基本錯誤紀錄。
- SQLite／local uploads 視並行使用量或部署需求升級 PostgreSQL／S3-compatible storage。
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

## 建議下一步共同工作優先序

優先順序以真正家庭驗證與公開 GitHub 閱讀為主：

1. **確認 MVP 啟動與核心流程**
   - 核心目標是讓一個家庭能建立旅程、加入、設定偏好、收集想法、編輯每日行程及匯出。
   - 檔案盤點不能證明這些流程已可用；先由維護者補充實際 smoke-test 結果。

2. **清理公開資料與安全邊界**
   - 確認 `.env`、API key、`data/`、上傳檔案、家人資料與 generated artefact 均未進入 repository。
   - 在公開前補充 license、setup、privacynotice／data handling 文件及 sanitized demo data。

3. **驗證約束優先序與衝突呈現**
   - 確認 `neutral`／`avoid`／`unacceptable` 在 UI、儲存與匯出中一致。
   - 確認旅程例外不會覆寫個人通例，以及 AI 不會替成員決定妥協。

4. **補齊家人最常用的手機工作流**
   - 優先 joining、偏好問卷、想法收集、確認日期、每日行程與查看文件。
   - 再依觀察決定是否加入投票、留言、日期匯出或更完整文件摘要。

5. **確認 AI 失敗時仍可使用既有行程**
   - 測試 Mock、Ollama、Claude 的切換與失敗回退。
   - 確保資料可檢視、可編輯且不可被 AI 輸出覆蓋為唯一來源。

6. **建立最低限度備份與部署操作**
   - 下一步再考慮雲端 VM 時，先補充 SQLite／`./data` 備份、restore、HTTPS、健康檢查與基本日誌。

7. **根據單一家庭反饋決定後續模組**
   - 不要先建立地圖、社群、訂票、付款、複雜費用分攤或訂閱。
   - 僅在實際需求存在時再增加 calendar export、comments、voting、exchange rates 等功能。

## GitHub 協作建議

準備公開或邀請家人協作時：

- 讓[架構盤點](ARCHITECTURE.md)與此進度文件成為版本化文件入口。
- 保留 [README](README.md) 作為執行與設定入口，[PROJECT_BRIEF](PROJECT_BRIEF.md) 作為產品決策來源，[AGENTS](AGENTS.md) 作為維護規則。
- 公開前另做一輪程式碼、`data/`、設定檔與 generated/vendor 內容盤點。
- 變更後更新本文的「已確認／待確認」區塊；不要把描述錯寫成已測試通過。
- 功能討論應以產品需求與實際家庭反饋為優先，不在 MVP 提前實作長期商業或社群功能。
