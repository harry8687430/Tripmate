# Family Trip Planner

家庭旅遊規劃 PWA。第一版提供旅程共識整理、個人通例偏好、本次旅程例外期望、想法、每日行程、文件、簡易預算與 AI 規劃。

個人偏好透過結構化問卷設定，會沿用到未來旅程；每次旅程也有自己的日期、預算區間、步行量、目的與特殊期望問卷。本次旅程的期望與例外優先於通例。若家人之間發生衝突，AI 應列出待討論事項與替代方案，不自行決定誰妥協。

## Local development

```bash
docker compose up --build
```

The Docker build compiles the React frontend inside a Node build stage before
starting FastAPI. This means changes under `web/` are included by rebuilding
the image; a separate host-side `npm run build` is not required for Docker.

Useful troubleshooting commands:

```bash
docker compose build --no-cache api
docker compose up -d
docker compose logs -f api
```

Open <http://localhost:8080>.

The API is also available at <http://localhost:8080/api/health>.

## Configuration

Copy `.env.example` to `.env` when using AI:

- `AI_PROVIDER=mock` keeps the app fully local and returns a useful demo plan.
- `AI_PROVIDER=ollama` uses a local Ollama endpoint.
- `AI_PROVIDER=claude` uses `ANTHROPIC_API_KEY` on the server only.

No API key is ever sent to the browser.

## Data

SQLite and uploaded files are stored in the Docker volume mounted at `./data`.
Use the in-app export action for a portable JSON/Markdown backup.

## Project guidance

- `AGENTS.md` contains repository rules and product horizons.
- `PROJECT_BRIEF.md` is the compact product source of truth.
- `CLAUDE.md` is a short handoff for Claude/Claude Code and describes the
  invariants that must be preserved when editing the project.

## Future packaging

The web app is a PWA already. Capacitor can later wrap the built frontend without changing the API or data model.
