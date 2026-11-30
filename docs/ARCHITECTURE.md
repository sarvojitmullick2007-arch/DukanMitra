# Architecture

## Overview

DukaanMitra is a voice-first retail assistant for Indian small shops. It is a
single repository with three separated layers that communicate over HTTP:

```
FRONTEND (React/Vite)  --HTTP/JSON-->  BACKEND (Express/JavaScript)  --Prisma-->  DATABASE (Neon Postgres)
```

## Folder structure

```
DukaanMitra/
├── frontend/            # React + Vite client
│   ├── index.html
│   ├── vite.config.js   # root=frontend, envDir=repo root
│   └── src/
│       ├── main.jsx     # entry
│       ├── App.jsx      # app shell + pages/components (kept monolithic on purpose)
│       ├── Login.jsx    # auth screen (dev-only autofill)
│       ├── services/    # centralized API layer (api.js, voice-api.js, voice-config.js)
│       └── styles/ *.css
├── backend/             # Express + JavaScript API
│   └── src/
│       ├── server.js    # app bootstrap, CORS, routes, error handler
│       ├── config.js    # zod-validated env
│       ├── lib/prisma.js# single Prisma client
│       ├── middleware/  # JWT auth
│       ├── routes/      # HTTP routes (handlers + inline zod validation)
│       ├── services/    # business logic (business, gemini, units, matcher, provider status)
│       └── types.js     # command schema/types
├── database/
│   ├── prisma/          # schema.prisma, migrations/, seed.js
│   └── scripts/         # check-neon.mjs
├── shared/types/        # reserved for cross-layer types
├── docs/                # ARCHITECTURE, API, DATABASE
├── scripts/             # dev.mjs, check-backend.mjs
├── neon.ts              # Neon CLI config (kept at root for the neon CLI)
├── .env / .env.example / .gitignore
└── package.json         # root orchestrator (single package, no workspaces)
```

## Frontend architecture

- `main.jsx` mounts `App`; `App` gates on a JWT token and renders `Login` when
  unauthenticated.
- All network access is centralized in `src/services/api.js` (`authFetch`) and
  `src/services/voice-api.js`. The base URL comes from `VITE_API_URL`
  (default `http://localhost:4000`) — no hardcoded URLs in components.
- The frontend has no database access and no server secrets. `VITE_*` variables
  are the only values exposed to the browser.
- `App.jsx` is intentionally kept as a single file (pages/components/modals) to
  avoid UI regressions; the folder can be split later without behavior change.

## Backend architecture

- `server.js` builds the Express app: CORS (`FRONTEND_ORIGIN`), JSON body limit,
  `/health`, mounts `/api/{auth,products,insights,reminders,shop,voice}`, and a
  final error handler that returns `{ error }`.
- `config.js` validates env with zod; `lib/prisma.js` exports one shared client.
- `middleware/auth.js` verifies the 7-day JWT and sets `req.auth`.
- `routes/` contain request handlers with inline zod validation (no separate
  controller/validator layer, to keep behavior identical).
- `services/` hold business logic; `business.js` performs product matching, unit
  conversion, atomic stock updates, idempotency, and reversals in a DB transaction.
- `services/provider-status.js` is the single readiness source used by `/health`
  and `/api/voice/status`; `services/gemini.js` is the only AI boundary and
  performs transcription, translation, and command extraction server-side;
  `services/errors.js` maps expected failures to HTTP status codes.

## Database architecture

- Prisma schema at `database/prisma/schema.prisma`; datasource uses
  `DATABASE_URL` (pooled) and `directUrl DATABASE_URL_UNPOOLED` (migrations).
- The backend is the only layer that imports the Prisma client.
- Migrations live in `database/prisma/migrations`; seed is idempotent.

## Layer communication

- Frontend → Backend: `authFetch` adds `Authorization: Bearer <jwt>` and JSON
  content type; 401 clears the token and emits `dm:unauthorized`.
- Backend → Database: Prisma over the Neon connection string from env.
- CORS: backend allows `FRONTEND_ORIGIN` (default `http://localhost:5173`);
  loopback origins are allowed only outside production.

## Deliberate deviations from the reference layout

- Single root `package.json` (no per-layer packages/workspaces) to avoid churn.
- `App.jsx` not split into pages/components; route handlers not split into
  controllers/validators — both are behavior-preserving choices.
- `neon.ts` and `.env` stay at the repo root (Neon CLI + `dotenv` cwd).