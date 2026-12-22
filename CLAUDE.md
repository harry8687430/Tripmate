# Family Trip Planner: Claude Handoff

## Read first

1. `SPEC.md` - system specification v1.0 (single source of truth for private cloud deployment, auth, storage, and AI).
2. `AGENTS.md` - repository rules, product horizons, and working constraints.
3. `PROJECT_BRIEF.md` - current product source of truth.
4. `README.md` - setup, configuration, and user-facing run instructions.

Read only the directly affected source files after that. Do not scan `node_modules/`, `web/dist/`, or `data/`.

## Project shape

- Frontend: React + TypeScript + Vite in `web/`.
- Backend: FastAPI in `server/app.py`.
- Runtime: Docker Compose at the repository root.
- Persistent data: SQLite and uploads under `data/`, mounted into the container.
- Browser entry: the backend serves the built frontend from `/app/static`.
- AI: server-side provider abstraction. Supported providers are Mock, Ollama, Gemini (Google AI Studio), and Claude.

## Commands

Use `./dev.sh` from WSL; its output is pre-trimmed to save tokens.

```bash
./dev.sh status        # docker, api, health, ollama, model in 5 lines
./dev.sh check         # python syntax check (seconds, no Docker)
./dev.sh build         # tsc + vite + image build, errors only
./dev.sh up            # rebuild and start at http://localhost:8080
./dev.sh logs [n]      # last n api log lines
./dev.sh ai [chars]    # run AI plan on first trip, short preview
```

The Docker image now builds `web/` inside a Node build stage. Do not restore a direct `COPY web/dist` from the host; that causes stale frontend files after a rebuild.

## Environment

- Claude Code runs in WSL (Ubuntu) as user `qq` (native install in `~/.local/bin`); Docker Desktop and Ollama run on Windows. Do not run it as root: root-created files under `/mnt/c` become read-only for `qq`, and `chown` has no effect there.
- Ollama listens on `0.0.0.0:11434` (Windows user env `OLLAMA_HOST`); the container reaches it via `host.docker.internal`. Model: `qwen3:14b`, called via `/api/chat` with `think: false`, `num_ctx` 8192 and `num_predict` 1800 (env `OLLAMA_NUM_CTX` / `OLLAMA_NUM_PREDICT`). The plan prompt is a compact text brief built by `plan_brief()` (profile+trip merged, polarity resolved), not raw JSON; raw JSON was ~4.5k tokens of IDs and timestamps.
- `web/node_modules` was installed on Windows; host-side `npm run build` fails in WSL. Verify frontend with `./dev.sh build`.
- Docker needs WSL integration for Ubuntu enabled; without it `/mnt/c` bind mounts point at an empty directory inside the Docker VM.

## Product invariants

- A personal profile is a reusable default across trips.
- A trip questionnaire is a one-trip exception and has higher priority than the profile.
- Every constraint uses exactly three states (SPEC v1.1): `yes` (可以), `no` (不可以), `any` (無所謂). Legacy mapping: `neutral`→`any`, `avoid`/`unacceptable`→`no`.
- `no`, including allergies and food prohibitions, is a prominent warning ("someone strongly dislikes this"), never an exclusion filter. Member unavailable dates remain a hard scheduling constraint.
- `any` means no special requirement, not a request to force the item into the itinerary. Unanswered optional questions fall back to the profile, then `any`.
- Conflicts must be visible as 2–3 poll options. Polls are one member one vote, the owner cannot override, ties use a recorded lottery. The AI must not invent who agrees to compromise.
- AI edits are diff proposals applied by the owner; every apply is versioned; booking-backed anchors cannot be moved by AI.
- Trip start and end dates define the calendar range. Members mark dates inside that range; they do not type arbitrary unavailable dates.
- Custom questionnaire entries belong to their own category and must not appear in another category.
- User-entered names, notes, diary text, and document contents must remain unchanged; only UI strings are translated.
- Provider API keys (including `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_CLIENT_SECRET`, and R2 credentials) stay server-side and must never be sent to browser code.
- Existing trip data must remain viewable when AI fails.
- Cloud Run must maintain `max-instances=1` (Litestream/SQLite single-writer safety) and `min-instances=0`.
- R2 Bucket must forbid Public Access; file downloads/previews require backend permission checks followed by short-lived Presigned URLs or a streaming proxy.
- Document uploads default to `private` on backend write (`documents.visibility`), with an immediate frontend confirmation prompt (defaulting to shared / `trip_shared`) via `PATCH /api/trips/{trip_id}/documents/{doc_id}`.

## Change workflow

1. Inspect the affected API/UI files and preserve the existing simple structure.
2. Make the smallest coherent change with `apply_patch`.
3. Run the narrowest relevant build or syntax check, then the broader check when practical.
4. Report what was verified and what could not run in the current environment.

Prefer explicit IDs, timestamps, trip ownership checks, locale resources, and JSON-friendly records. Keep database, file storage, authentication, and AI provider details behind replaceable boundaries. Do not add speculative long-term features to the MVP.

## Current limitations

- Authentication uses Google OAuth 2.0 / OpenID Connect for authentication (cookie session), paired with invitation codes for trip authorization (plus `DEV_MOCK_AUTH` for local dev); real email magic links are deferred.
- The app is online-first for editing. Itinerary data and `trip_shared` tickets are cached for offline read-only Today mode; offline editing and conflict resolution are not promised.
- Flights, hotels, prices, and transport generated by AI are suggestions and require human verification.
- Booking/payment, live transport APIs, push notifications, public trips, subscriptions, and billing are deferred. Expense splitting is planned as the last v1.1 phase.
