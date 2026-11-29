# DukaanMitra

Voice-first retail operations for Indian small shops. The project is a single
repository with three clearly separated layers: `frontend/` (React + Vite),
`backend/` (Express + JavaScript API), and `database/` (Prisma + Neon Postgres).

## Run the app

Configure PostgreSQL, a JWT secret, and a voice provider in `.env` (copy
`.env.example`), then start both layers with one command:

```powershell
npm.cmd install
npm.cmd run prisma:generate
npm.cmd run prisma:migrate
npm.cmd run db:seed
npm.cmd run dev
```

`npm run dev` starts the backend (`:4000`) and the Vite frontend (`:5173`)
together. To run them separately:

```powershell
npm.cmd run dev:backend
npm.cmd run dev:frontend
```

Open `http://localhost:5173`. Create an account, or use the seeded test account
(`TEST_EMAIL` / `TEST_PASSWORD`, default `test@dukaanmitra.in` / `test1234`). In
local development the login screen shows **Autofill Test Credentials** (only when
`VITE_TEST_EMAIL`/`VITE_TEST_PASSWORD` are set and `import.meta.env.DEV`); it
fills the fields but you still click Sign in. Voice runs on a local Whisper.cpp
service by default; business actions require the database.

## Voice providers

`VOICE_PROVIDER` selects the speech backend:

- `local` (default) — Whisper.cpp via `WHISPER_URL` (default `http://whisper:8080`).
  Docker Compose starts it with a persistent model volume. It detects the spoken
  language (`WHISPER_LANGUAGE=auto`) and translates to English
  (`WHISPER_TRANSLATE=true`) before the local command interpreter runs.
- `openai` — OpenAI Whisper transcription plus GPT command interpretation; needs
  `OPENAI_API_KEY`.

Set `OPENAI_VOICE_FALLBACK_ENABLED=true` only if OpenAI may be used when the
local service fails. Without it, local mode never calls OpenAI. The server needs
FFmpeg for local audio conversion (installed in the backend Docker image).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start backend + frontend together |
| `npm run dev:backend` | Start the API (`:4000`) |
| `npm run dev:frontend` | Start the Vite dev server (`:5173`) |
| `npm run build` | Build frontend and syntax-check the backend |
| `npm run build:frontend` | Build the frontend |
| `npm run build:backend` | Syntax-check the API |
| `npm test` | Unit + integration tests (integration skips without creds) |
| `npm run db:check` | Verify Neon connectivity |
| `npm run prisma:generate` | Generate the Prisma client |
| `npm run prisma:migrate` | Create/apply a dev migration (safe, non-destructive) |
| `npm run db:seed` | Seed the test shop idempotently |

## Architecture

- `frontend/src/` — React, Vite, Recharts, Framer Motion UI and browser
  recording/TTS surfaces. All HTTP goes through `frontend/src/services`.
- `backend/src/` — Express REST API (`server.js`), validation, local/OpenAI
  transcription and interpretation boundary, and transaction business logic.
- `database/prisma/` — PostgreSQL schema, migrations, and idempotent seed.
- `docs/` — `ARCHITECTURE.md`, `API.md`, `DATABASE.md`.

The frontend never talks to Neon/Postgres directly; only the backend uses Prisma.
Secrets stay in root `.env` (git-ignored) and are never exposed to the browser.