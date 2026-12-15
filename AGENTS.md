# help-us — agent rules

Every PAQI project is a GitHub repository living locally at `~/code/<owner>/<repo>` (`~/code/paqi/help-us`, synced to `https://github.com/PakAirQuality/help-us`).

**Read both `AGENTS.md` (the rules) and `docs/` (what the project knows) at the start of every session before making changes.**

## Stack

Svelte 5 (runes) + SvelteKit + Tailwind CSS v4 + **Cloudflare Workers** (`@sveltejs/adapter-cloudflare`, **D1 SQLite** + **R2 object storage**) + **Better Auth** (stateless JWE Google SSO for `/admin`) + `@google/genai`, with a lazy local `node:sqlite` + disk fallback for offline Vitest runs on Node >= 22.13.

## Hard Rules & Invariants

1. **Never clamp, smooth away, or zero-fill an air-quality reading.** Missing data stays `null` (`—` in UI). Readings above 300 or 500 µg/m³ render as measured (`src/lib/aqi.ts`).
2. **Keep grading metadata off the wire.** `POST /api/step1` and `POST /api/step2` never return numeric `score` or `internal_notes` to the browser; those belong exclusively in `/admin`.
3. **Copywriting & style rules (enforced automatically by `tests/protocol.test.ts`):**
   - Never use unspaced em dashes. Either avoid em dashes or put spaces on both sides (` — `).
   - Never label the progress HUD or UI as `"taste check"`.
   - Never mention PAQI team size or hiring headcount numbers.
   - Always refer to `khalido.dev` (placed last in `CRAFT_REFERENCES`, folded with `kotools`) rather than using a full personal name.
4. **Workers-safe runtime & dual-storage boundary:**
   - Never import `node:sqlite`, `node:fs`, `node:path`, `node:http`, `node:https`, `node:net`, or `nodemailer` statically inside `src/`. Keep Cloudflare Workers cleanly bundleable (`node:crypto` is supported via `nodejs_compat`), with lazy Node test fallbacks strictly isolated in `src/lib/server/sql.ts` and `src/lib/server/storage.ts`.
   - All SQL queries go through `src/lib/server/sql.ts` (D1 `DB` binding in Workers; `node:sqlite` in Vitest), and all PDF resumes go through `src/lib/server/storage.ts` (R2 `UPLOADS` binding in Workers).
5. **Server-enforced gates, URL safety & `/admin` auth:**
   - Step 02 requires an HMAC-signed `session_token` (`kind: 'step1'`). Step 03 requires either a Step 02-unlocked session or an approved shortlist `ticket`, enforces the 230-word hard ceiling, and checks `%PDF-` magic bytes on the server.
   - `/admin` and `/api/admin/*` require either a verified Better Auth Google SSO session matching `ADMIN_ALLOWED_DOMAINS` / `ADMIN_ALLOWED_EMAILS` (`src/lib/server/auth.ts`) or a valid `ADMIN_TOKEN` (failing closed in production on short/placeholder tokens).
   - All candidate-supplied external URLs must pass `safeExternalHttpUrl` (`src/lib/url.ts`).
6. **Icon imports.** Import icons directly from `@lucide/svelte/icons/<icon-name>` — never from the `@lucide/svelte` barrel export (which pulls 4,500+ modules into Vite transforms).
7. **Gemini SDK.** Use `@google/genai` Interactions API (`ai.interactions.create` with `gemini-4-hydrogen` and `store: false`), never deprecated `generateContent` or `gemini-2.x` models.

## Knowledge Base (`docs/`)

- `docs/README.md` — Project overview, PAQI ecosystem map, and editorial voice.
- `docs/architecture.md` — 3-step funnel, D1/SQLite schema (`candidates` & `visits`), R2 PDF storage, zero-dependency telemetry, and curiosity signals (`WARONSMOG`, DevTools, Slide `00`).
- `docs/security.md` — Better Auth Google SSO allowlist, SSRF defenses, URL scheme validation, CSP, proxy IP resolution, and production `ADMIN_TOKEN` fail-closed rules.
- `docs/deployment.md` — Production Cloudflare deployment guide for `help-us.hawanama.org` (`wrangler` + `ko publish`, D1, R2, and Google OAuth setup).

## Rebuild Verification Protocol

Run `npm run verify` before every commit or deploy (`svelte-check --fail-on-warnings && vitest run && vite build`):

```bash
npm run verify
```
