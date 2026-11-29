# Plan: Integrate Neon Postgres into DukaanMitra

## Context (verified)
- Prisma datasource is `postgresql` reading `DATABASE_URL` (`prisma/schema.prisma`). No `directUrl` yet.
- `.env` has `DATABASE_URL=""` (empty) → nothing connected. `scripts/check-neon.mjs` already tests connectivity with `pg` (`npm run db:check`).
- Migrations exist at `prisma/migrations/0001_init`; seed at `prisma/seed.ts`; API reads DB via Prisma only. No app-code DB changes needed beyond config.

## Decisions
- Use Neon **pooled** URL for the running app (`DATABASE_URL`) and **direct** URL for Prisma migrations (`DIRECT_URL`).
- Neon requires SSL; keep `sslmode=require`. Pooled URL adds `pgbouncer=true&connect_timeout=15`.
- Use a Neon **dev branch** for local work; keep production branch separate (Neon branching), same code.

## Steps

### 1. Create the Neon database (user action, with instructions)
1. Sign in at https://console.neon.tech → **Create project** (choose a region close to users, e.g. AWS ap-south-1).
2. Note the project ID and default branch (`main`).
3. In **Connection Details** copy two strings (toggle "Connection pooling" on for the pooled one):
   - **Pooled** (port `-pooler`, has `pgbouncer=true`).
   - **Direct** (no `-pooler`).
4. (Optional) Create a `dev` branch for local testing; use its direct URL locally.

### 2. Configure `.env` (and `.env.example`)
- `DATABASE_URL` = pooled string + `&sslmode=require&pgbouncer=true&connect_timeout=15`.
- `DIRECT_URL` = direct string + `&sslmode=require`.
- Keep `JWT_SECRET`; set `OPENAI_API_KEY` for voice. Never commit `.env`.
- Update `.env.example` with `DATABASE_URL` and `DIRECT_URL` placeholders + comments (pooled vs direct).

### 3. Prisma schema
- Add `directUrl = env("DIRECT_URL")` to the datasource so `prisma migrate` uses the direct connection while the app uses the pooled one.

### 4. Connectivity check
- Run `npm run db:check` → expect `Connected to Neon database: <db>`.

### 5. Generate, migrate, seed
- `npm run prisma:generate`
- `npm run prisma:migrate` (applies `0001_init` via `DIRECT_URL`)
- `npm run db:seed` (creates test user/shop/products/sales/purchases/reminders)

### 6. Run
- `npm run build:api` then `npm run dev:api` (API on :4000).
- `npm run dev` (frontend :5173). Sign in with seeded test account (or Autofill in dev).

### 7. Validate
- `db:check` connects; `prisma migrate` applies cleanly; seed inserts rows.
- Login works; dashboard shows seeded data; add product persists after refresh; a voice/text sale updates inventory + transaction in Neon.
- Re-run `db:seed` → no duplicates (idempotent).

## Risks / notes
- Neon SSL is mandatory; a missing `sslmode=require` causes connection failures.
- Use pooled URL for the app (serverless-friendly) and direct for migrations; mixing them can break `migrate`.
- Pooled connections + long transactions are fine here (short Prisma transactions).
- No new dependencies required (`pg`, Prisma already present). No frontend changes.
- Credentials are user-provided; do not hardcode or commit them.

## Out of scope
Switching ORM/driver (e.g. Neon serverless driver), production branch promotion, CI wiring.