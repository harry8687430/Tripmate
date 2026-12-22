# Family Trip Planner 架構盤點

> 本文件整合目前倉庫中的 `SPEC.md`、`AGENTS.md`、`PROJECT_BRIEF.md`、`README.md` 與 `CLAUDE.md` 資訊。
>
> **這是架構規格與文件層級盤點，請清楚區分「文件定案（目標規格）」與「程式碼待實作／待驗證」。** 尚未讀取程式碼確認或尚未實作的細節會明確標示。

## 專案定位

Family Trip Planner 是以廣島家庭旅遊為第一個實際使用情境的旅遊規劃 PWA。目標是協助家人從分散的想法整理成共享、實用且可確認的行程；同時納入個人通例偏好、本次旅程例外、想法、每日行程、文件與簡易預算。

產品優先考量：

- 家庭共同使用與低摩擦操作，特別適合長輩使用。
- 預設私密，旅程僅對受邀成員可見。
- AI 提供建議與整理；日期、預訂、價格與交通仍須由人確認。
- 可攜式資料與部署方式，MVP 優先使用本機 Docker。
- 未來仍需保留 PWA、換儲存、換資料庫、換 AI provider 與行動裝置封裝的替換點。

相關文件：

- [系統規格書 v1.0（單一真相來源）](SPEC.md)
- [專案規則與工作限制](AGENTS.md)
- [產品簡報與決策](PROJECT_BRIEF.md)
- [本機執行與設定](README.md)
- [Claude Code 接手說明](CLAUDE.md)
- [目前進度與下一步](PROJECT_PROGRESS.md)

## 文件描述的技術組成

### 前端

- 位置：`web/`
- 技術：React、TypeScript 與 Vite。
- 介面需要支援 Traditional Chinese 與 English；日期、時間、時區與貨幣格式應依語系處理。
- 主題由系統偏好決定，並支援手動淺色／深色覆寫。
- UI 應保持行動裝置可用與較友善的觸控目標。
- 使用者輸入的名稱、備註、日記文字與文件內容不得被翻譯或改寫；文件中只要求翻譯介面字串。
- 前端應透過共同資料／服務邊界取得功能，不應把 provider 或伺服器金鑰邏輯塞進元件。

**待確認：** React 入口、路由、元件結構、狀態管理及實際測試檔案不在本次文件盤點範圍內，需讀取前端原始碼後確認。

### 後端

- 位置：`server/app.py`
- 技術：FastAPI。
- 文件將後端描述為單一後端入口／簡單單檔結構；後續若明確需要較大拆分才應重構。
- 後端負責提供 API、匯出／刪除旅程等服務，以及文件所述的應用資料協調。
-瀏覽器進入點由後端提供已建置的前端，文件指出靜態前端位於 `/app/static`。

**待確認：** 實際 API 路徑、路由切分、驗證方式、錯誤處理與資料模型欄位需檢閱 `server/app.py`後確認。

### 資料儲存

- **資料庫（文件定案）**：使用 SQLite；本機寫入掛載於 `./data`，私人雲端透過 **Litestream** 持續複寫至 **Cloudflare R2 Private Bucket**（專屬前綴如 `litestream/`）。
- **檔案儲存（文件定案）**：透過 `StorageBackend` 抽象介面隔離實作：
  - 本機開發：`LocalStorage`（寫入 `./data`）。
  - 私人雲端：`R2Storage`（S3-compatible API 寫入 Cloudflare R2 `uploads/` 前綴）。
- **私密存取與清理（文件定案）**：R2 Bucket 禁止 Public Access，下載與預覽須經後端權限驗證後發放短時效 Presigned URL（例如 5 分鐘）或由後端串流代理；上傳限制白名單副檔名（`.pdf`, `.jpg`, `.jpeg`, `.png`, `.webp`）與單檔大小上限，並使用隨機 `storage_key`，刪除旅程時須連動刪除 R2 對應檔案。
- **程式碼待實作**：`StorageBackend`、`R2Storage`、Litestream 啟動／還原腳本、`documents.visibility`（`private` / `trip_shared`）權限過濾與 Presigned URL 發放尚待於程式碼中實作與驗證。

## 部署與執行邊界

### 本機開發

預設執行方式：

```bash
docker compose up --build
```

Docker 多階段映像會在 Node 階段建置 `web/`，再啟動 FastAPI，不依賴宿主機已存在的 `web/dist`。主服務預期於 <http://localhost:8080>；健康檢查預期於 `/api/health`。

CLAUDE handoff 額外列出開發輔助指令：

```bash
./dev.sh status
./dev.sh check
./dev.sh build
./dev.sh up
./dev.sh logs [n]
./dev.sh ai [chars]
```

**待確認：** 這些指令是否仍與本機環境完全一致，以及是否存在額外開發腳本，需讀取腳本後確認；本文件只依據 handoff 描述。

### 部署方向（私人雲端定案 vs. 待實作）

- **文件定案（`SPEC.md`）**：
  - 私人雲端部署於 **Google Cloud Run**，設定 `max-instances=1`（確保 SQLite 單一寫入安全）與 `min-instances=0`（最大化免費額度）。
  - 容器啟動時整合 **Litestream** 從 Cloudflare R2 還原並持續複寫 SQLite WAL。
  - 現階段先專注讓私人部署穩定上線，去敏感化的開源部署範例延後整理。
  - 未來仍保留 Capacitor 包裝 PWA 的相容性，核心 API 與資料模型維持可重用。
- **程式碼待實作**：Cloud Run 部署設定、整合 Litestream 的容器啟動腳本、健康檢查與雲端 Secret Manager 注入流程尚未實作與驗證。

## PWA 與瀏覽器體驗

- 項目文件將前端定位為可安裝的 PWA。
- Vite PWA plugin 用於 shell快取／安裝能力。
- MVP 是 online-first：只保證應用 shell 的快取，不宣稱完整離線編輯。
- 完整離線編輯需先設計衝突合併與同步策略。
- 檔案應允許未來以 Capacitor 包裝 Android／iOS，不應依賴瀏覽器專屬假設，核心資料流需維持可移植。

**待確認：** Service Worker、快取範圍、安裝資產、更新策略與離線退回畫面的實作細節沒有在本次閱讀範圍內確認。

## AI provider 邊界

文件描述的 provider 抽象包括：

| Provider | 用途／文件描述 | 狀態 |
| --- | --- | --- |
| Mock | 開發與本機 demo，應回傳可用示範行程 | 既有規格 |
| Ollama | 本機模型，文件提及 RTX 4060 Ti 16GB 本機模型實驗 | 既有規格 |
| Gemini | **Google AI Studio Paid Tier**（如 `gemini-3.5-flash-lite` / `gemini-3.8-flash`），私人雲端預設選項；需 `GEMINI_API_KEY` | **文件定案，程式碼待實作** |
| Claude | 伺服器端 hosted fallback；需使用 `ANTHROPIC_API_KEY` | 既有規格 |

設定面向：

- `AI_PROVIDER=mock`：完全本機示範規劃。
- `AI_PROVIDER=ollama`：呼叫本機 Ollama endpoint。
- `AI_PROVIDER=gemini`：伺服器端呼叫 Google AI Studio（Gemini API），為雲端部署預設。
- `AI_PROVIDER=claude`：伺服器端呼叫 Claude。

CLAUDE handoff 額外描述 Windows 上 Ollama 透過 `host.docker.internal` 供容器使用，並提及一組實驗模型參數與 compact text brief；這些屬於開發環境與模型執行細節，仍需由實際設定／程式確認。

AI 邊界規則：

- API key 必須保留在伺服器端，絕不可送到瀏覽器。
- UI 不應直接依賴特定 provider；provider 差異應位於服務介面後。
- AI 的交通、價格、旅館與航班資訊都只是建議，不是權威資料。
- 當 AI 不可用時，既有行程仍需可檢視與編輯。
- 個人通例與旅程例外的優先順序需送入規劃流程，旅程例外高於通例。
- 成員衝突應列為討論事項並提供替代方案，不能假定任何人願意妥協。

**待確認：** provider介面方法、錯誤與 timeout 行為、實際 prompt 組裝、模型回傳格式、fallback 順序與成本控制機制需讀取後確認。

## 約束與資料語義

問卷約束限定為三種（SPEC v1.1；程式碼仍為舊值 `neutral`／`avoid`／`unacceptable`，待遷移）：

- `yes`（可以）。
- `no`（不可以）：一律只作提醒（標示「有人很排斥」），含過敏與飲食禁忌，不作排除條件；過敏項目須醒目標示。
- `any`（無所謂）：沒有特殊要求，不代表應強行安排該項目；未填選填題時的預設。

唯一排程硬條件是成員不能去的日期。舊值遷移：`neutral` → `any`；`avoid`、`unacceptable` → `no`。自訂項目應屬於原分類，不應混入其他分類。

旅程資料的優先順序：

1. 個人 profile 是跨旅程可重用的通例預設。
2. 本次旅程問卷是一趟旅程的例外，優先於個人通例。
3. 成員之間衝突不得由 AI 默默選擇犧牲者，應保留討論與多組替代方案。

**待確認：** 實際儲存欄位、匯出格式、資料遷移／版本設計及衝突紀錄的表示方式需讀取程式與匯出實作後確認。

## 預期主要資料流

以下是文件內容支持的概念流程；不代表已驗證每個實際 API 或畫面步驟：

1. 家人透過旅程建立或邀請碼加入旅程。
2. 成員設定可重用的個人偏好 profile。
3. 成員設定本次旅程的日期、預算、步行量、目的、例外與妥協意願。
4. 系統或成員收集想法與外部連結。
5. 系統組織每日行程，並與文件及簡易預算協同呈現。
6. AI 根據已合併、優先順序已解決的偏好與例外產生建議或方案。
7. 成員檢視衝突、確認日期與行程，並做人工修正。
8. 使用者可透過 JSON／Markdown 匯出取得可攜版本，旅程刪除則透過 API surface 提供。
9. 上傳文件或參考資料需與旅程關聯並持久保存。

**待確認：** 邀請碼驗證、成員權限、資料所有權、旅程關聯機制、匯出內容及刪除順序等細節尚待驗證。

## 隱私、安全與認證邊界

- 產品預設私密，不應引入公開旅程探索或公開家庭使用者內容。
- **雙層認證與授權（文件定案，程式碼待實作）**：
  - **Authentication**：雲端採用 **Google OAuth 2.0 / OIDC** 一鍵登入，以 `HttpOnly` / `Secure` / `SameSite=Lax` Cookie 維護 Session；本機開發保留 `DEV_MOCK_AUTH`。
  - **Authorization**：保留**旅程邀請碼**作為授權門檻（綁定 `trip_members`），所有 API 須驗證使用者是否為目標 `trip_id` 成員，區分 `owner` 與 `member` 角色。
- **敏感文件權限雙軌制（文件定案，程式碼待實作）**：
  - `documents.visibility` 支援 `private`（僅 `uploader_id` 與 `owner` 可見）與 `trip_shared`（同旅程成員可見）。
  - 後端上傳預設寫入 `private`，上傳完成後由前端跳出確認視窗（預設選中「接受（共享給家人）」），呼叫 `PATCH /api/trips/{trip_id}/documents/{doc_id}` 更新或於列表中切換。
- 所有密鑰（`GEMINI_API_KEY`、`ANTHROPIC_API_KEY`、`GOOGLE_CLIENT_SECRET`、R2 金鑰）僅保留伺服器端，透過環境變數／Secret Manager 注入。
- 公開開源時不得包含家人資料、`.env`、API key、生成的 `data/` 或私人部署設定（開源整理於私人部署穩定後再進行）。
- 儲存、認證、AI provider、檔案、資料庫與未來計費都應保留可替換邊界。

**待確認／待實作：** Google OAuth 流程、Session Cookie、`trip_members` 角色權限、文件雙軌驗證與 R2 Presigned URL 皆屬 `SPEC.md` 定案規格，尚待實作與測試驗證。

## 維護準則

依目前文件建議：

- 行為變更前先讀 `README.md`、`PROJECT_BRIEF.md` 與直接受影響檔案。
- 優先小型、連貫變更，維持簡單的單檔後端／前端結構。
- 使用明確 ID、時間戳、旅程 scope、locale 資源與 JSON-friendly 資料。
- 不要把 provider-specific logic 或商業規則硬塞進 UI。
- 不要實作延期長期功能或非 MVP 範圍。
- 變更後可用的窄範圍檢查是：Python 語法、Docker build／image、前端 build 與容器日誌。
