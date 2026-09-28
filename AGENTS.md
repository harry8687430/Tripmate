# Codex Project Notes

## Project
- Family Trip Planner: a family travel planning PWA.
- Product goal: help a family turn scattered ideas into a practical, mutually acceptable itinerary for the Hiroshima trip planned for late March / early April 2027.
- Primary validation target: one family using the app together. Optimize for clarity and low friction before adding commercial features.
- Main app flow: gather trip consensus, preferences, ideas, daily itinerary, documents, budget, and AI planning.
- The product is private by default. Do not introduce public trip discovery or public user content in the MVP.
- Keep API keys server-side only. Do not send provider keys to the browser.
- Separate reusable personal profile preferences from trip-specific expectations. Never use a one-off trip exception to overwrite a person's long-term profile.
- Questionnaire constraints use `neutral`, `avoid`, and `unacceptable`; preserve this distinction in storage, exports, AI prompts, and UI.
- Food safety is not the same as dislike: allergies and complete prohibitions must remain hard constraints, with custom items supported.

## Stack
- Frontend: React + TypeScript + Vite in `web/`.
- Backend: FastAPI in `server/app.py`.
- Local runtime: Docker Compose from the repository root.
- The Docker image builds `web/` in a Node multi-stage build; do not depend on a stale host `web/dist` directory.
- Data: SQLite and uploads in `data/` through the Docker volume.
- PWA: Vite PWA plugin, installable on mobile and designed to be wrapped by Capacitor later.
- AI: provider abstraction with Mock for development, Ollama for local models, and server-side Claude fallback.
- Keep storage behind an abstraction so local files can later move to S3-compatible storage or Cloudflare R2.

## Product decisions
- PWA first; do not start with a native mobile rewrite.
- The same Docker image should be usable locally and on a small cloud VM later.
- Traditional Chinese and English are the supported UI locales. Keep date, time, timezone, and currency formatting locale-aware.
- Theme defaults to the system preference and supports manual light/dark overrides.
- Use invitation codes and a low-friction family workflow in the current MVP. Real email magic links require an email delivery provider and are a later integration.
- The current MVP is online-first. Cache the app shell, but do not claim full offline editing until conflict handling exists.
- Use MIT licensing for the open-source codebase. Never include family data, `.env`, API keys, or generated `data/` in the repository.

## Scope boundaries
- Current MVP: trip creation/joining, preferences, ideas and links, AI planning, days, uploaded documents, simple budget, and export/delete API surfaces.
- Explicitly deferred: automatic booking/payment, live transport APIs, embedded maps, complex expense splitting, push notifications, public trips, subscriptions, and full offline editing.
- AI-generated transport, prices, hotels, and flights are suggestions only and require human verification.
- AI precedence rule: a trip-specific expectation overrides a general profile preference for that trip. Conflicting member expectations become explicit discussion items with alternatives; the AI must not choose a person to sacrifice or assume consent.

## Product horizons
- Short term: validate the Hiroshima family workflow with a small PWA and keep interactions friendly for older family members.
- Mid term: deploy the same container to a reliable shared URL, add backups/restore/monitoring, improve authentication and collaboration, and publish a sanitized MIT-licensed open-source project.
- Long term: package with Capacitor for Android/iOS, support broader users and multiple trips, add optional maps/transport/photos/diaries/expense modules, and evaluate paid AI/storage/export services.
- Do not implement long-term features speculatively. Preserve their extension points through stable IDs, ownership, locale resources, provider interfaces, portable exports, and replaceable storage/authentication boundaries.
- Store submission, public community content, automatic booking/payment, moderation, and billing require separate privacy, security, legal, and operational review.

## Common Commands
- Start app: `docker compose up --build`
- Frontend build check: `cd web` then `npm run build`
- Python syntax check: `python -m py_compile server/app.py`

## Working Style
- Before changing behavior, read `README.md`, `PROJECT_BRIEF.md`, and the directly affected files.
- Keep changes small and aligned with the current simple single-file backend/frontend structure unless a larger split is clearly needed.
- Prefer Docker Compose for app verification when Docker is available.
- Avoid committing secrets, generated `data/`, local `.env`, or dependency folders.
- Preserve the portable data model: prefer explicit IDs, timestamps, trip-scoped records, and JSON-friendly values.
- When adding a feature, keep provider-specific code out of UI components and business rules.
- Maintain a usable fallback when AI is unavailable; existing itinerary data must remain viewable and editable.
- For future store packaging, avoid browser-only assumptions in core flows and keep touch targets/mobile layout usable.
