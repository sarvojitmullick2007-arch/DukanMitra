# API

Base URL: `http://localhost:4000` (configurable via `VITE_API_URL` on the
frontend). All `/api/*` routes except `auth` and `voice/status` require a
`Authorization: Bearer <jwt>` header. Errors return `{ "error": string }`.

## Health

`GET /health` → `{ ok: true, integrations: { database, gemini }, voice: { provider, geminiConfigured }, gemini: { configured, clientReady, model, timeoutMs }, transcription: "ready" | "not_configured" }`

## Auth

`POST /api/auth/register`
- Body: `{ email, password, name?, shopName? }`
- 200: `{ token, user: { id, email, name }, shopId }`
- 400 invalid, 409 email exists, 503 JWT not configured.

`POST /api/auth/login`
- Body: `{ email, password }`
- 200: `{ token, user, shopId }`
- 401 invalid credentials, 409 account has no shop, 503 not configured.
- Auth routes are rate-limited (20 attempts / 15 min per IP → 429).

## Products (auth required)

- `GET /api/products` → `Product[]` (with `inventory`).
- `POST /api/products` — body `{ name, baseUnit, brand?, variant?, sellingPrice?, purchaseCost?, lowStockThreshold?, quantityBase? }` → 201 `Product`.
- `PATCH /api/products/:id` — partial fields incl. `quantityBase` (records an ADJUSTMENT) → `Product`.
- `DELETE /api/products/:id` → `{ status: 'deleted', id }`.

## Insights (auth required)

- `GET /api/insights/summary` → `{ todaySales, todayPurchases, inventoryValue, lowStock }`.
- `GET /api/insights/sales?period=today|week|month` → `{ period, total, series: [{ d, v }] }`.
- `GET /api/insights/top-movers` → `{ top: [...], slow: [...] }`.
- `GET /api/insights/transactions` → last 50 transactions with sale/purchase items.

## Reminders (auth required)

- `GET /api/reminders` → `Reminder[]`.
- `POST /api/reminders` — `{ text, dueAt (ISO), frequency? }` → 201 `Reminder`.
- `PATCH /api/reminders/:id` — `{ text?, dueAt?, frequency?, completed? }` → `Reminder`.
- `DELETE /api/reminders/:id` → `{ status: 'deleted', id }`.

## Shop (auth required)

- `GET /api/shop` → `{ id, name, currency, ownerName, ownerEmail }`.
- `PATCH /api/shop` — `{ name?, currency?, ownerName? }` → updated shop.

## Voice (auth required for transcribe/interpret/execute)

- `GET /api/voice/status` → `{ provider, available, gemini, model, languages, integrations, transcription }` (public).
- `POST /api/voice/transcribe` (multipart `audio`) → `{ interactionId, transcript, original, language, task, provider, command }`; 503 when Gemini is unavailable.
- `POST /api/voice/interpret` — `{ text }` → `{ command }`; uses Gemini text interpretation.
- `POST /api/voice/execute` — headers `Idempotency-Key`, body `{ command, confirmed? }` → execution result (`executed` / `confirmation_required` / `already_processed` / `answered` / `clarification_required`).