# Family Trip Planner Brief

Use this file as the short source of truth for product decisions. Keeping it current reduces repeated explanation and token use.

## Goal
Help a family turn scattered trip ideas into a shared, practical itinerary with budget, documents, and AI-assisted planning. The first real use case is a Hiroshima family trip planned for late March / early April 2027.

## Product principles
- Family-first: optimize for low-friction collaboration and older family members, not feature breadth.
- Private by default: a trip is visible only to invited members.
- Human-confirmed: AI suggests and organizes; people confirm dates, bookings, prices, and transport.
- Portable: local Docker development, readable exports, and minimal dependence on a single cloud vendor.
- Extensible: preserve clean boundaries for future mobile packaging, open source, and paid services.

## Current Scope
- Trip overview and shared consensus.
- Trip creation and invitation-code joining.
- Personal profile questionnaire: walking target, food preferences, lodging style, transport style, budget level, and accessibility needs. These are reusable defaults across trips.
- Trip-specific questionnaire: date range, per-person full-trip budget range, daily walking target, trip goals, explicit exceptions, flexibility, and stated willingness to compromise. These override personal defaults for that trip only.
- Questionnaire constraints use three states: neutral, avoid, and unacceptable. Custom items can be added repeatedly within every category.
- Idea collection with notes and external links.
- Daily itinerary entries.
- Document upload/reference storage.
- Simple budget tracking.
- AI planning through Mock, local Ollama, or server-side Claude.
- PWA installation, responsive mobile UI, Traditional Chinese/English UI skeleton, and system/light/dark theme support.
- JSON/Markdown export and trip deletion API surfaces.

## Decisions
- Build as a PWA first.
- Keep secrets on the server; never expose Claude or other provider keys to browser code.
- Use Docker Compose as the default local run path.
- Use SQLite and local uploads in `./data` for the family MVP.
- Keep database and storage access behind replaceable boundaries so PostgreSQL and S3-compatible storage can be added later.
- Use a provider interface: Mock for development, Ollama for the RTX 4060 Ti 16GB local-model experiment, and Claude as a hosted fallback.
- Treat personal profile preferences as defaults and trip-specific expectations as higher-priority overrides.
- When member expectations conflict, AI must show the conflict as a discussion item, propose multiple compromise options, and never invent who is willing to compromise.
- Hard constraints include allergies, complete food prohibitions, impossible dates, and items marked unacceptable. Soft constraints are marked avoid; unselected items are not hard restrictions but should not be repeated unnecessarily.
- Use MIT licensing for the public codebase when the repository is opened.
- Use Capacitor as the likely future path to Android/iOS store packaging.

## Deferred roadmap

### Short term: family validation

- Use the PWA for the Hiroshima family trip and observe which flows are actually used.
- Improve the most important family workflows: joining, entering preferences, collecting ideas, confirming days, and viewing documents on a phone.
- Add real email magic-link authentication only when invite codes become insufficient.
- Add voting, comments, richer document AI summaries, and calendar export based on real family feedback.
- Add a complete backup archive including uploaded attachments.

### Mid term: reliable shared service and open source

- Deploy the same Docker image to a small cloud VM so family members can use a stable shared URL while the developer computer is offline.
- Add HTTPS, scheduled backups, restore documentation, health checks, and basic error logging.
- Move from SQLite/local uploads to PostgreSQL and S3-compatible storage only when concurrent use or deployment needs justify it.
- Add conflict-safe offline viewing and later offline editing/sync after a merge strategy is designed.
- Publish the code under MIT License with setup documentation, sanitized demo data, and no private deployment settings.
- Add optional embedded maps, live transport data, photos, diaries, expense splitting, and exchange-rate support as separate modules.

### Long term: mobile product and sustainable service

- Package the PWA with Capacitor for Android/iOS and complete store privacy, account deletion, permissions, and review requirements.
- Support account management, multiple trips, stronger roles/permissions, and a smoother onboarding flow for people outside the original family.
- Add AI usage accounting, provider quotas, model selection, and privacy controls.
- Keep the core planning workflow free while evaluating paid AI usage, storage, advanced exports, family plans, or subscriptions.
- Consider public trip templates or community content only after private trip collaboration is reliable and moderation/privacy rules exist.
- Treat automatic booking/payment as a separate high-risk integration, never as an implicit extension of AI suggestions.

## Long-term compatibility requirements

- Keep user-visible strings in locale resources rather than embedding them throughout components.
- Keep dates, timezones, currencies, IDs, and ownership explicit in the data model.
- Keep AI, database, file storage, authentication, and billing behind replaceable service boundaries.
- Keep exports readable and versioned so a trip can be migrated to another deployment.
- Keep browser core flows compatible with future Capacitor packaging.
- Keep private family data, secrets, and provider-specific deployment files outside the public repository.

## Non-goals for the MVP
- Automatic booking or payment.
- Treating AI-generated flight, hotel, price, or transport information as authoritative.
- Full offline editing before merge/conflict behavior is designed.
- Shipping family test data, API keys, or private deployment settings in the open-source repository.
