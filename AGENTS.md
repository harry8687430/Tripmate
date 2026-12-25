# Codex Project Notes

## Project
- Family Trip Planner: a family travel planning PWA.
- Product goal: help a family turn scattered ideas into a practical, mutually acceptable itinerary for the Hiroshima trip planned for late March / early April 2027.
- Primary validation target: one family using the app together. Optimize for clarity and low friction before adding commercial features.
- Main app flow: gather trip consensus, preferences, ideas, daily itinerary, documents, budget, and AI planning.
- The product is private by default. Do not introduce public trip discovery or public user content in the MVP.
- Keep API keys (including `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_CLIENT_SECRET`, and R2 credentials) server-side only via environment variables or Secret Manager. Do not send provider keys to the browser.
- Separate reusable personal profile preferences from trip-specific expectations. Never use a one-off trip exception to overwrite a person's long-term profile.
- Product positioning (SPEC v1.1): make independent travel feel like a guided group tour — the trip owner acts as tour leader and plans with AI; family members fill only 5 required questions and vote.
- Questionnaire constraints use `yes` (可以), `no` (不可以), and `any` (無所謂); preserve this in storage, exports, AI prompts, and UI. Legacy mapping: `neutral`→`any`, `avoid`/`unacceptable`→`no`.
- `no` (including allergies and food prohibitions) is a visible warning only, never an exclusion filter; allergy-related items must still be highlighted prominently. Member unavailable dates remain a scheduling hard constraint.

## Stack
- Frontend: React + TypeScript + Vite in `web/`.
- Backend: FastAPI in `server/app.py`.
- Local runtime: Docker Compose from the repository root.
- The Docker image builds `web/` in a Node multi-stage build; do not depend on a stale host `web/dist` directory.
- Data: SQLite (local `./data` via Docker volume; replicated in private cloud via **Litestream** to a **Cloudflare R2** Private Bucket under `litestream/`).
- File storage: `StorageBackend` abstraction (`LocalStorage` `./data` for local dev; `R2Storage` S3-compatible API under `uploads/` for cloud). R2 Bucket must forbid Public Access; downloads/previews require backend auth checks followed by short-lived Presigned URLs or a streaming proxy.
- Document permissions (dual-track `documents.visibility`): backend writes default to `private` (visible only to uploader and trip `owner`). On upload completion, the frontend prompts whether to share with family members in the same trip (UI defaults to accept / `trip_shared`, user can opt for `private`), updatable via `PATCH /api/trips/{trip_id}/documents/{doc_id}` and switchable in the list.
- PWA: Vite PWA plugin, installable on mobile and designed to be wrapped by Capacitor later.
- AI: provider abstraction with Mock for development, Ollama for local models, **Gemini (Google AI Studio Paid Tier)** as the private cloud default, and server-side Claude fallback.

## Product decisions
- PWA first; do not start with a native mobile rewrite.
- The same Docker image is used locally and for private cloud deployment on **Google Cloud Run** (`max-instances=1` for SQLite single-writer safety, `min-instances=0` to maximize free tier).
- Traditional Chinese and English are the supported UI locales. Keep date, time, timezone, and currency formatting locale-aware.
- Theme defaults to the system preference and supports manual light/dark overrides.
- **Dual-layer auth**: use **Google OAuth 2.0 / OpenID Connect** one-click login (`HttpOnly` / `Secure` / `SameSite=Lax` cookie session; `DEV_MOCK_AUTH` retained for local dev) paired with **trip invitation codes** bound to `trip_members` (`owner` and `member` roles). Real email magic links are deferred.
- The app is online-first for editing. Itinerary data and `trip_shared` tickets are cached for offline read-only viewing (Today mode); do not claim offline editing until conflict handling exists.
- Use MIT licensing for the open-source codebase. Never include family data, `.env`, API keys, or generated `data/` in the repository.

## Scope boundaries
- Current MVP: trip creation/joining, preferences, ideas and links, AI planning, days, uploaded documents, simple budget, and export/delete API surfaces.
- Planned (SPEC v1.1, in priority order): cloud deployment → AI booking-document extraction as fixed itinerary anchors → simplified questionnaire + polls/lottery + proxy members → tour-grade structured itinerary with AI diff proposals and versions → Today mode + offline read-only + read-only share links → expense tracking and splitting.
- Polls: one member one vote, the owner cannot override results, ties are broken by a recorded lottery.
- Explicitly deferred: automatic booking/payment, live transport APIs, embedded maps (Google Maps URL links are allowed), push notifications, public trips, subscriptions, and full offline editing.
- AI-generated transport, prices, hotels, and flights are suggestions only and require human verification.
- AI precedence rule: a trip-specific expectation overrides a general profile preference for that trip. Conflicting member expectations become 2–3 poll options; the AI must not choose a person to sacrifice or assume consent.
- AI must never modify the confirmed itinerary directly: it produces diff proposals that the owner applies, every apply is versioned, and booking-backed anchors cannot be moved by AI.

## Product horizons
- Short term: get the **private cloud deployment** (Cloud Run + Litestream + R2 + Google OAuth + Gemini) running reliably first, and validate the Hiroshima family workflow with older family members.
- Mid term: harden backups/restore/monitoring, and after private deployment is stable, publish a sanitized MIT-licensed open-source project.
- Long term: package with Capacitor for Android/iOS, support broader users and multiple trips, add optional maps/transport/photos/diaries/expense modules, and evaluate paid AI/storage/export services.
- Do not implement long-term features speculatively. Preserve their extension points through stable IDs, ownership, locale resources, provider interfaces, portable exports, and replaceable storage/authentication boundaries.
- Store submission, public community content, automatic booking/payment, moderation, and billing require separate privacy, security, legal, and operational review.

## Common Commands
- Start app: `docker compose up --build`
- Frontend build check: `cd web` then `npm run build`
- Python syntax check: `python -m py_compile server/app.py`

## Working Style
- Before changing behavior, read `SPEC.md` (single source of truth), `README.md`, `PROJECT_BRIEF.md`, and the directly affected files.
- Keep changes small and aligned with the current simple single-file backend/frontend structure unless a larger split is clearly needed.
- Prefer Docker Compose for app verification when Docker is available.
- Avoid committing secrets, generated `data/`, local `.env`, or dependency folders.
- Preserve the portable data model: prefer explicit IDs, timestamps, trip-scoped records, and JSON-friendly values.
- When adding a feature, keep provider-specific code out of UI components and business rules.
- Maintain a usable fallback when AI is unavailable; existing itinerary data must remain viewable and editable.
- For future store packaging, avoid browser-only assumptions in core flows and keep touch targets/mobile layout usable.
- Git workflow: never edit directly on `main`; always create and work on a branch first. Related follow-up changes for the same topic can stay on the same branch, and always commit verified changes on the branch before reporting completion so every step is easy to revert.
