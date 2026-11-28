# Plan: Make DukaanMitra real end-to-end (Auth + Product CRUD + Voice wiring + Live data)

## Goal
Convert the current Demo-Mode mock into a working flow: **sign in → load shop data from DB → speak/type a command → AI interprets → validated DB transaction updates inventory → UI reflects it.** Demo Mode remains as a labelled fallback when backend/keys are absent.

## Current state (verified)
- Frontend `src/App.tsx`: polished UI, but in-memory state, hardcoded analytics (`salesData` line 29, top-sellers line 87), voice records but never uploads (`onstop` line 74 just shows a message).
- `src/services/voice-api.ts`: defines `getVoiceStatus` + `uploadRecording` (unused). No token handling.
- Backend `server/src`: real engine exists — `interpreter.ts`, `product-matcher.ts`, `units.ts`, `business.ts` (Prisma transaction, idempotency, stock checks, sales/low-stock queries). Only `/api/voice/*` routes are mounted (`index.ts:7`). `requireAuth` exists but **nothing issues a JWT**.
- `prisma/schema.prisma`: full models (User, Shop, Product, Inventory, Transaction, Sale/Purchase, Reminder, Notification, VoiceInteraction). No seed, no product CRUD.

## Decisions (defaults chosen)
- **Auth**: add `/api/auth/register` + `/api/auth/login` issuing a JWT (`jsonwebtoken` + `bcryptjs`, already deps). Payload `{userId, shopId}` to match `requireAuth`. Registration creates `User` + a default `Shop` in one transaction. **One shop per user for MVP.**
- **Token storage**: `localStorage` key `dm_token`; `voice-api` and a new `api.ts` attach `Authorization: Bearer`.
- **Product CRUD**: new `/api/products` router (GET list, POST create+inventory, PATCH, DELETE), `requireAuth`, scoped by `req.auth.shopId`.
- **Live vs demo**: when `apiMode==='live'`, load products/transactions from API and route commands through backend; otherwise keep current local demo behavior unchanged.
- **Transcription model**: replace placeholder `model:'gpt-transcribe' as never` (`voice.ts:16`) with `whisper-1`.
- **Idempotency**: frontend generates `crypto.randomUUID()` per execute call; sent as `Idempotency-Key`.

## Out of scope (leave as-is / future)
Hardware device; multi-shop switching; supplier & reminder CRUD UI; undo/reversal UI; language selection beyond Hinglish; offline/PWA; refresh-token flow.

## Ordered tasks

### 1. Backend auth
- Add `server/src/routes/auth.ts`: `POST /register` (validate email/password, hash, create User+Shop tx, sign JWT), `POST /login` (verify, sign JWT). Use `env.JWT_SECRET`; return 503 if unset.
- Mount `app.use('/api/auth', authRouter)` in `server/src/index.ts`.
- Add `server/src/middleware/requireShop` reuse of existing `requireAuth` (no change needed; payload already has shopId).

### 2. Backend product CRUD
- Add `server/src/routes/products.ts` (all `requireAuth`):
  - `GET /` → products + inventory for `req.auth.shopId`.
  - `POST /` → create Product (name, brand?, variant?, baseUnit, sellingPrice?, purchaseCost?, lowStockThreshold) + Inventory (quantityBase) in a tx.
  - `PATCH /:id` → update fields / inventory quantity (as ADJUSTMENT transaction for audit).
  - `DELETE /:id` → delete (cascade inventory).
- Mount `app.use('/api/products', productsRouter)`.

### 3. Backend live-data endpoints (replace hardcoded analytics)
- Add `server/src/routes/insights.ts` (`requireAuth`):
  - `GET /summary` → today sales, purchases today, inventory value, low-stock count.
  - `GET /sales?period=today|week|month` → revenue series/aggregate (reuse `sales_query` logic).
  - `GET /top-movers` → fast/slow moving from SaleItem counts.
  - `GET /transactions` → recent transactions list.
- Mount `app.use('/api/insights', insightsRouter)`.

### 4. Frontend API layer
- Add `src/services/api.ts`: `authFetch(path, opts)` injecting bearer token; helpers `login`, `register`, `listProducts`, `createProduct`, `updateProduct`, `deleteProduct`, `getSummary`, `getSales`, `getTopMovers`, `getTransactions`, plus existing voice calls.
- Update `voice-api.ts` to use `authFetch` and add `interpret(text, token)` + `execute(command, idempotencyKey, token)`.

### 5. Frontend sign-in
- Add `src/Login.tsx` (email/password, toggle register/login) using `api.ts`; on success store token + `shopId`, reload.
- In `App.tsx`, if no token and `apiMode!=='demo'`-capable, show Login; keep Demo Mode entry button.

### 6. Wire voice + data in App.tsx (live mode only)
- On mount with token: fetch products, summary, transactions; replace `initialProducts`/`txSeed`/hardcoded analytics with API data.
- `mic` `onstop`: if live → `uploadRecording` → `interpret` → `execute` (with idempotency key) → refresh products/txs → `respond` with backend message. Keep current demo `handleCommand` for demo mode.
- Wire Inventory "Add product"/search, Alerts "Restock by voice", Transactions to live data.

### 7. Seed + config
- Add `prisma/seed.ts` (sample shop products incl. loose goods) and `prisma.seed` in `package.json`; add `db:seed` script.
- Fix `voice.ts` transcription model to `whisper-1`.
- Confirm `.env` has `DATABASE_URL`, `OPENAI_API_KEY`, `JWT_SECRET` (≥24 chars), `FRONTEND_ORIGIN`.

### 8. Validation
- `npm run typecheck` (both tsconfigs) and `npm run build` (frontend + `build:api`).
- `npm run db:check`, `prisma:generate`, `prisma:migrate`, `db:seed`.
- Manual end-to-end: register → add product via UI → "Sell 2 kg rice" by text → verify inventory decremented + transaction row + idempotency (repeat same key = already_processed) → low-stock alert appears → reload persists.
- Voice: with `OPENAI_API_KEY` set, record → transcript → command → execute; without key, confirm graceful Demo Mode.

## Risks
- `whisper-1` model name/limits; 15 MB multer limit vs recording length.
- CORS `FRONTEND_ORIGIN` must match Vite origin; Vite proxy/`VITE_API_URL` for prod.
- Decimal precision in JSON (Prisma `Decimal` serialized as string) — parse in UI.
- JWT expiry handling (401 → re-login); no refresh token (MVP).
- `latest` dependency versions may drift build; consider pinning if build breaks.

## Open question (defaulted)
- Transcription model defaulted to `whisper-1`; switch if the account uses a different OpenAI audio model.