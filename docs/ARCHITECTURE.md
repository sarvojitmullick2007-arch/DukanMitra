# Architecture

## Overview

DukaanMitra is a voice-first retail assistant for Indian small shops. It is a
single repository with three separated layers that communicate over HTTP:

```
FRONTEND (React/Vite)  --HTTP/JSON-->  BACKEND (Express/TS)  --Prisma-->  DATABASE (Neon Postgres)
```

## Folder structure

```
DukaanMitra/
├── frontend/            # React + Vite client
│   ├── index.html
│   ├── vite.config.ts   # root=frontend, envDir=repo root
│   ├── tsconfig*.json
│   └── src/
│       ├── main.tsx     # entry
│       ├── App.tsx      # app shell + pages/components (kept monolithic on purpose)
│       ├── Login.tsx    # auth screen (dev-only autofill)
│       ├── services/    # centralized API layer (api.ts, voice-api.ts)
│       └── styles/ *.css
├── backend/             # Express + TypeScript API
│   ├── tsconfig*.json
│   └── src/
│       ├── server.ts    # app bootstrap, CORS, routes, error handler
│       ├── config.ts    # zod-validated env
│       ├── lib/prisma.ts# single Prisma client
│       ├── middleware/  # JWT auth
│       ├── routes/      # HTTP routes (handlers + inline zod validation)
│       ├── services/    # business logic (business, interpreter, transcriber, units, matcher)
│       └── types.ts     # command schema/types
├── database/
│   ├── prisma/          # schema.prisma, migrations/, seed.ts
│   └── scripts/         # check-neon.mjs
├── shared/types/        # reserved for cross-layer types
├── docs/                # ARCHITECTURE, API, DATABASE
├── scripts/dev.mjs      # runs backend + frontend together
├── neon.ts              # Neon CLI config (kept at root for the neon CLI)
├── .env / .env.example / .gitignore
└── package.json         # root orchestrator (single package, no workspaces)
```

## Frontend architecture

- `main.tsx` mounts `App`; `App` gates on a JWT token and renders `Login` when
  unauthenticated.
- All network access is centralized in `src/services/api.ts` (`authFetch`) and
  `src/services/voice-api.ts`. The base URL comes from `VITE_API_URL`
  (default `http://localhost:4000`) — no hardcoded URLs in components.
- The frontend has no database access and no server secrets. `VITE_*` variables
  are the only values exposed to the browser.
- `App.tsx` is intentionally kept as a single file (pages/components/modals) to
  avoid UI regressions; the folder can be split later without behavior change.

## Backend architecture

- `server.ts` builds the Express app: CORS (`FRONTEND_ORIGIN`), JSON body limit,
  `/health`, mounts `/api/{auth,products,insights,reminders,shop,voice}`, and a
  final error handler that returns `{ error }`.
- `config.ts` validates env with zod; `lib/prisma.ts` exports one shared client.
- `middleware/auth.ts` verifies the 7-day JWT and sets `req.auth`.
- `routes/` contain request handlers with inline zod validation (no separate
  controller/validator layer, to keep behavior identical).
- `services/` hold business logic; `business.ts` performs product matching, unit
  conversion, atomic stock updates, idempotency, and reversals in a DB transaction.

## Database architecture

- Prisma schema at `database/prisma/schema.prisma`; datasource uses
  `DATABASE_URL` (pooled) and `directUrl DATABASE_URL_UNPOOLED` (migrations).
- The backend is the only layer that imports the Prisma client.
- Migrations live in `database/prisma/migrations`; seed is idempotent.

## Layer communication

- Frontend → Backend: `authFetch` adds `Authorization: Bearer <jwt>` and JSON
  content type; 401 clears the token and emits `dm:unauthorized`.
- Backend → Database: Prisma over the Neon connection string from env.
- CORS: backend allows `FRONTEND_ORIGIN` (default `http://localhost:5173`).

## Deliberate deviations from the reference layout

- Single root `package.json` (no per-layer packages/workspaces) to avoid churn.
- `App.tsx` not split into pages/components; route handlers not split into
  controllers/validators — both are behavior-preserving choices.
- `neon.ts` and `.env` stay at the repo root (Neon CLI + `dotenv` cwd).