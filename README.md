# DukaanMitra

Voice-first retail operations for Indian small shops.

## Run the app

The app is backend-only (no Demo Mode). Configure PostgreSQL, OpenAI, and a JWT secret in `.env`, then:

```powershell
npm.cmd install
npm.cmd run prisma:generate
npm.cmd run prisma:migrate
npm.cmd run db:seed
npm.cmd run build:api
npm.cmd run dev:api
```

In a second terminal run the frontend:

```powershell
npm.cmd run dev
```

The frontend starts at `http://localhost:5173`. Create an account (or sign in with the seeded `demo@dukaanmitra.in` / `demo1234`) to load your shop. Voice transcription and AI interpretation require `OPENAI_API_KEY`; business actions require the database.

## Production architecture

- `src/` — React, TypeScript, Vite, Recharts, Framer Motion UI and browser recording/TTS surfaces.
- `server/src/` — Express REST API, validation, OpenAI transcription/interpretation boundary, and transaction business logic.
- `prisma/schema.prisma` — PostgreSQL models for shops, inventory, sale/purchase ledgers, audit-friendly reversals, reminders, and voice history.

Copy `.env.example` to `.env`, configure PostgreSQL and secure server-only keys, then run:

```powershell
npm.cmd run prisma:generate
npm.cmd run prisma:migrate
npm.cmd run dev:api
```

The voice routes require a JWT and will refuse transcription or business actions until their corresponding integration is configured. The AI only returns a validated structured command; the business service performs product matching, unit conversion, stock validation, idempotency checks, and a database transaction.
