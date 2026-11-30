# Overall Audit Report and Remediation Plan

## Status

Audit complete. No source files were changed during this audit. The only existing working-tree change is the pre-existing modification to `frontend/src/App.jsx`.

## Scope and Method

Reviewed the repository structure, package scripts, backend routes/services, frontend voice flow, Docker Compose, Prisma/Neon setup, tests, and documentation. Read-only Git commands were used for status and diffs. No database reset, migration, deployment, or secret exposure was performed.

## Current Verified State

- Runtime source is JavaScript/JSX: backend is ESM (`backend/src/server.js`), frontend is React/Vite (`frontend/src/main.jsx`, `frontend/src/App.jsx`).
- No tracked `tsconfig*.json` files remain. `neon.ts`, `package-lock.json`, `.env.example`, and `frontend/src/App.jsx` are tracked; `.env` is untracked and ignored.
- Local Whisper is the default provider. Compose starts `whisper-init`, waits for it to complete, starts `whisper`, waits for health, then starts the backend.
- The Whisper model is persisted in the `whisper-models` volume. The init container verifies `/models/ggml-small.bin`.
- Backend and Whisper health checks pass in the recorded local run. English and Hindi samples produced valid sale commands. Bengali translation works through direct Whisper and partially through backend conversion.
- Business logic preserves stock, idempotency, confirmation, undo, unit conversion, and low-stock query behavior.
- `npm test` previously passed 18/18 tests; local interpreter tests passed 9/9.
- `git status --short` currently shows only ` M frontend/src/App.jsx`.

## Goods

1. **Migration is materially complete.** Runtime files are `.js`/`.jsx`; stale TypeScript configs are gone; Prisma schema and `neon.ts` remain intentionally.
2. **Local voice integration is real, not a stub.** Backend FFmpeg conversion, Whisper HTTP inference, provider status, frontend mic flow, typed fallback, and confirmation UI are connected.
3. **Docker startup is ordered correctly.** Model download is a completed init step; Whisper and backend use health gates; the model volume survives restarts.
4. **Business invariants are strong.** Sales use conditional stock decrement, idempotency keys prevent duplicate writes, undo creates reversals, and unit conversion rejects cross-type conversions.
5. **Secret hygiene is good.** `.env` is ignored, `.env.example` contains placeholders, and no secret was committed or printed.
6. **Frontend duplicate-submit protection exists.** `submitting` guards typed and voice paths; confirmation uses the same idempotency key.
7. **README is mostly current for local Whisper.** It documents the default provider, model volume, FFmpeg requirement, and local-only behavior.

## Bads and Risks

### High Priority

1. **Health status is inconsistent.**
   - `backend/src/server.js:19` reports `transcription: ready` when Whisper is merely configured.
   - `backend/src/routes/voice.js:16-28` correctly checks actual Whisper `/health`.
   - Result: `/health` can say ready while `/api/voice/status` says unavailable.

2. **Frontend and backend timeouts conflict.**
   - `frontend/src/services/voice-api.js:23` aborts transcription after 45 seconds.
   - `backend/src/config.js:31` defaults Whisper timeout to 120 seconds.
   - Long local transcriptions can fail on the client before the server finishes.

3. **OpenAI fallback configuration is dead code.**
   - `OPENAI_VOICE_FALLBACK_ENABLED` is parsed and exposed in status.
   - `transcribeAuto` and `interpretAuto` never use it; local mode always stays local.
   - This is misleading configuration and a likely future bug.

4. **Whisper image is mutable.**
   - `docker-compose.yml:34,44` uses `ghcr.io/ggml-org/whisper.cpp:main`.
   - Rebuilds can change behavior without a repo change. Pin a version or digest.

5. **Dependency pinning is weak.**
   - Most `package.json` dependencies use `"latest"`.
   - Builds are not reproducible; a fresh install can pull breaking versions.

6. **Backend build check is too weak.**
   - `package.json:12` uses `node --check backend/src/server.js`.
   - It does not validate imports, route wiring, or the rest of the backend.

7. **Voice error mapping is incomplete.**
   - `backend/src/services/whisper.js:21-25` maps timeout only for `AbortError`; Node timeout aborts may surface as `TimeoutError`.
   - Unknown product/no-match errors are generic `Error`s and fall through to HTTP 500 instead of a client-correct 400/404.
   - `backend/src/routes/voice.js:88-92` only special-cases insufficient stock.

### Medium Priority

8. **Authentication hardening is limited.**
   - Auth rate limiting is in-memory (`backend/src/routes/auth.js:10-20`) and resets on restart; it is not multi-instance safe.
   - JWTs last 7 days with no revocation list.
   - CORS always allows loopback origins (`backend/src/server.js:13-17`), including in production.

9. **Test coverage has gaps.**
   - No committed frontend tests.
   - No route-level tests for `/api/voice/status`, transcribe, interpret, execute, auth, or error mapping.
   - Integration test requires `DATABASE_URL` and skips otherwise.
   - `build:backend` does not compensate for missing route tests.

10. **Documentation is stale in key places.**
    - `docs/ARCHITECTURE.md` still references `server.ts`, `config.ts`, `App.tsx`, `tsconfig*.json`, `seed.ts`, and `shared/types/`.
    - `docs/DATABASE.md` still references `prisma.ts` and `seed.ts`.
    - `docs/API.md` health example omits the current voice fields.

11. **Whisper language/translation behavior is inconsistent.**
    - Compose always passes `-tr` to `whisper-server`, while `WHISPER_TRANSLATE` is only sent by the backend form.
    - `WHISPER_TIMEOUT_MS` is not passed through Compose.
    - Short Bengali audio was misdetected as English; backend conversion of a longer Bengali sample dropped `rice`.
    - `response_format=json` returns no reliable language field, so `language` is often null.

12. **Frontend maintainability is weak.**
    - `frontend/src/App.jsx` is a single 474-line component.
    - `frontend/src/styles.css` is effectively minified into two long lines.
    - `frontend/index.html` lacks a normal HTML document shell.
    - `tailwind.config.js` points at `.tsx` paths and Tailwind appears unused by the current CSS.

13. **Repository hygiene.**
    - `server/` is empty.
    - Temporary audit/test artifacts remain under `C:\Users\sarvo\AppData\Local\Temp\kilo\`.
    - `package.json` uses `npm.cmd` in scripts, which is Windows-specific.
    - `@neon/env` and possibly `tailwindcss` are unused dependencies.

### Low Priority

14. `getVoiceStatus` is fetched only on token/page changes; provider availability changes are not polled.
15. `confirmPending` has no explicit double-click guard, though idempotency makes duplicate execution safe.
16. `demo-note` is used for a live-connected message, which is misleading naming.
17. `docs/API.md` says all non-auth routes require JWT, but `voice/status` is public; this is documented later but could be clearer.

## Improvements

1. Make health reporting single-source: `/health` should call the same provider readiness logic as `/api/voice/status`.
2. Align client timeout with server timeout, or make both configurable from one value.
3. Resolve the fallback contract: implement OpenAI fallback only when explicitly enabled, or remove the dead configuration and status field.
4. Pin Whisper image and all npm dependencies; add a lockfile maintenance step.
5. Strengthen backend validation with an import/syntax check across backend files, not just `server.js`.
6. Introduce typed API errors for no-product, ambiguous-product, missing-field, and provider failures; map them to 400/404/409/503/504 consistently.
7. Add route-level tests using mocked Prisma/Whisper/OpenAI and add a small frontend component test for voice status and duplicate-submit behavior.
8. Update architecture/database/API docs to the JavaScript layout and current health/voice contract.
9. Pass `WHISPER_TRANSLATE`, `WHISPER_TIMEOUT_MS`, and language settings consistently through Compose and backend.
10. Add a reproducible language-quality fixture set for English, Hindi, and Bengali; treat dropped product names as a release blocker for voice accuracy.
11. Split `App.jsx` and CSS only after behavior is covered by tests; do not combine this with functional voice fixes.
12. Remove empty/unused artifacts and dependencies after verification.

## Prioritized Implementation Plan

1. **Configuration and health correctness**
   - Unify provider readiness.
   - Align timeouts.
   - Resolve fallback behavior.
   - Pass all Whisper settings through Compose.
   - Pin image and dependencies.

2. **Voice reliability**
   - Fix timeout error mapping.
   - Add language/task handling that does not depend on a null JSON language field.
   - Add Bengali regression fixtures and investigate FFmpeg conversion losing product tokens.
   - Keep local-only default behavior unchanged.

3. **API error correctness**
   - Add typed errors in product matching and voice execution.
   - Map unknown product to 400/404, ambiguous product to clarification, provider failures to 503/504.
   - Add route tests for these mappings.

4. **Test and build hardening**
   - Expand `build:backend` to check all backend modules.
   - Add frontend voice tests.
   - Keep integration tests opt-in via `DATABASE_URL`; never reset the Neon database.

5. **Documentation and cleanup**
   - Update `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/API.md`, and README script notes.
   - Remove empty `server/`, stale artifacts, and unused dependencies only after grep/build verification.
   - Remove temporary audit files outside the repo.

6. **UI maintainability (deferred)**
   - Split `App.jsx` and format CSS only after voice/API tests are green.
   - Fix `index.html` shell and Tailwind configuration or remove Tailwind.

## Validation Plan

- `npm test`
- `npm run build`
- `npm run db:check` only with existing credentials; do not reset or migrate production data.
- `docker compose config --quiet`
- Start Compose, wait for `whisper` and `backend` health, then:
  - `GET /health`
  - `GET /api/voice/status`
  - English, Hindi, and Bengali transcription fixtures
  - Typed `show low stock items`
  - Unknown-product and insufficient-stock error mapping
- Verify `git diff --check` and `git status --short` contain no secrets or unintended files.

## Out of Scope

- No Neon database reset, destructive migration, or production data change.
- No UI redesign or architecture/framework change.
- No new business features.
- No secret rotation or deployment.
- No commit or push.

## Open Questions

None. The recommended default remains local-only Whisper; OpenAI fallback must be explicitly enabled and tested before it is advertised.