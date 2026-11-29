# Plan: Production Readiness, Voice-First Reliability & DB-Backed Test Login

## Context (verified in repo)
- Demo code is isolated and removable: `src/services/api.ts:3-5`, `src/Login.tsx:3,48`, `src/App.tsx:24-42,89,108-121,146,161-184,203,211`.
- Voice pipeline exists end-to-end (`App.tsx` mic → `voice-api.uploadRecording` → `server/src/routes/voice.ts` `/transcribe` → `interpreter.ts` → `business.ts`), but:
  - No confirmation/correction/undo handling; `create_reminder`, `undo_transaction` intents are emitted by the interpreter but rejected by `business.executeCommand`.
  - Stock update has a race: `business.ts` reads `quantityBase`, checks `lessThan`, then `increment` in a Read-Committed transaction → concurrent sales can oversell.
  - Transcription model hardcoded `whisper-1` inline in the route.
- Seed (`prisma/seed.ts`) only creates user+shop+products with hardcoded `demo@dukaanmitra.in`/`demo1234`; no sales/purchases/reminders; not idempotent for transactions.
- No automated tests; `package.json` has no `test` script.
- Schema lacks `Shop.address`, `Shop.preferredLanguage`, `Product.category` (required by seed spec).

## Decisions (defaults chosen)
- **Transcription**: extract to `server/src/services/transcriber.ts`, model from `TRANSCRIPTION_MODEL` env (default `whisper-1`). Recommend `gpt-4o-transcribe` for better Hinglish/brand-name accuracy; switch by env only, no frontend change. (Evaluation in Risks.)
- **Auth expiry**: keep 7d JWT; on any 401 the frontend clears the token and returns to Login. Add a small in-memory rate limiter on `/api/auth/*` (no new dependency).
- **Corrections**: implement `undo_transaction` as a `REVERSAL` transaction (never delete history); implement confirmation via a `confirmed` flag.
- **Tests**: use built-in `node:test` + `tsx` (already a devDep) — no new test framework. Integration tests skip (clearly reported) when `DATABASE_URL`/`OPENAI_API_KEY` are absent.
- **Test login**: real seeded user; "Autofill Test Credentials" only fills fields (does not log in), rendered only when `import.meta.env.DEV` and `VITE_TEST_EMAIL`/`VITE_TEST_PASSWORD` are set. Never in production build.

## Ordered tasks

### 1. Remove all Demo Mode
- `api.ts`: delete `DEMO_TOKEN`, `isDemo`, `loginDemo`.
- `Login.tsx`: remove demo import + button.
- `App.tsx`: delete `DEMO_*` constants, `runDemo`, every `token === api.DEMO_TOKEN` branch, and the TEMP DEMO badge; `loadAll` always calls the API; on failure show a clear error toast (no sample fallback).

### 2. Schema + migration for seed requirements
- Add `Shop.address String?`, `Shop.preferredLanguage String @default("Hinglish")`, `Product.category String?`.
- Generate migration (`prisma migrate dev --create-only` when DB available; otherwise commit `prisma migrate diff` SQL). Document that applying requires a DB.

### 3. Idempotent, realistic seed (`prisma/seed.ts`)
- Read `TEST_EMAIL`/`TEST_PASSWORD` (dev fallback), `TEST_SHOP_NAME`.
- Upsert user (bcrypt hash), shop (with address/language), products (upsert by `shopId+name`, include `category`, loose goods in KG/L, low-stock items).
- Insert sample SALE/PURCHASE transactions with deterministic `idempotencyKey`s (safe re-run), correct items/totals/dates, plus reminders and a low-stock product.
- Never delete existing data; only add/update the test shop's own records.

### 4. Test-login autofill (dev only)
- `.env.example`: add `VITE_TEST_EMAIL`, `VITE_TEST_PASSWORD`, `TEST_EMAIL`, `TEST_PASSWORD`, `TRANSCRIPTION_MODEL`, `FRONTEND_ORIGIN`.
- `Login.tsx`: "Autofill Test Credentials" button (gated by `import.meta.env.DEV` + env presence) that only sets email/password state.

### 5. Fix inventory race + business reliability (`server/src/services/business.ts`)
- Replace read-check-increment with atomic guard: `tx.inventory.updateMany({ where:{ productId, quantityBase:{ gte: qty } }, data:{ quantityBase:{ decrement: qty } } })`; if `count===0` throw insufficient-stock. Purchases use `increment`.
- Add `confirmed` param: return `confirmation_required` unless confirmed.
- Add `undo_transaction` → create `REVERSAL` tx reversing stock, `reversalOfId` set, original preserved.
- Add `create_reminder` handling (default dueAt +1 day).
- Extend `answerQuery`: `purchases_query`, `top_product_query`, `slow_movers_query`, and `period: 'yesterday'`.

### 6. Modular transcription + interpreter coverage
- `server/src/services/transcriber.ts`: `transcribe(buffer, filename, mime)` using `TRANSCRIPTION_MODEL`; `voice.ts` calls it.
- `interpreter.ts`: add enums `purchases_query`, `top_product_query`, `slow_movers_query`, period `yesterday`; keep strict schema.
- `voice.ts` `/execute`: accept `confirmed` from body; pass to business.

### 7. Voice-first UX states + confirmation/correction (`src/App.tsx`, `voice-api.ts`)
- Replace single `state` with stage machine: `idle | recording | transcribing | understanding | confirming | executing | success | error`.
- Render each stage visually; keep waveform only for recording (no fake success).
- On `confirmation_required`: store pending command + idempotency key, show Confirm / Edit / Cancel; Confirm resends with `confirmed:true`; Edit prefills typed input.
- Add Retry on error (reuse last transcript/command), Interrupt speech (cancel on new response), Replay (exists), and show the understood transcript/command.
- Keep typed input as secondary fallback.
- `voice-api.execute(command, key, confirmed?)`.

### 8. Auth expiry + rate limit
- `authFetch`: on 401 → `clearToken()` + `window.dispatchEvent(new Event('dm:unauthorized'))`; `App` listens and shows Login.
- `server/src/index.ts` or `routes/auth.ts`: tiny in-memory limiter (e.g., 20/15min per IP) for auth routes.

### 9. Automated tests (node:test + tsx)
- `tests/units.test.ts` — `toBase` conversions (kg/g, l/ml, cross-type rejection).
- `tests/schema.test.ts` — `commandSchema` valid/invalid, confirmation defaults.
- `tests/business.integration.test.ts` — register→product→sale/purchase/oversell/idempotency/undo/insights; **skips** if no `DATABASE_URL`.
- `tests/voice.integration.test.ts` — interpret+execute; **skips** if no `OPENAI_API_KEY`.
- `package.json`: `"test": "tsx --test tests/*.test.ts"`; report skipped integration tests explicitly.

### 10. Config/deploy hygiene
- `.env.example` documented; `config.ts` add `TRANSCRIPTION_MODEL` (default `whisper-1`).
- Ensure no hardcoded local URLs in prod (VITE_API_URL), CORS via `FRONTEND_ORIGIN`, error logging already present; add request error body shape note.

### 11. Validation
- `npm run typecheck`, `npm run build`, `npm run build:api`, `npm test` (unit pass; integration reported skipped without creds).
- With DB+keys: `prisma migrate`, `db:seed`, `dev:api`+`dev`, then the 10-step flow in section D (seed visible, autofill, login, add product persists, voice sale updates DB, refresh persists, no demo remnants, autofill absent in `vite build`).

## Risks / notes
- `gpt-4o-transcribe` availability/limits and 15 MB upload cap; model is env-swappable, default stays `whisper-1`.
- Migrations/seed/integration tests require a real Postgres + OpenAI key; cannot be fully verified in this sandbox — will be reported as skipped, not passed.
- `latest` deps may drift; pin if builds break.
- Confirmation + undo add commands but keep schema/stack unchanged.

## Out of scope
Hardware device, multi-shop switching, supplier CRUD UI, offline/PWA, refresh tokens, new UI framework.