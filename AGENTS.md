# help-us — agent rules

Every PAQI project is a GitHub repository living locally at `~/code/<owner>/<repo>` (`~/code/paqi/help-us`, synced to `https://github.com/PakAirQuality/help-us`).

**Read both `AGENTS.md` (the rules) and `docs/` (what the project knows) at the start of every session before making changes.**

## Stack

Svelte 5 (runes) + SvelteKit + Tailwind CSS v4 + `node:sqlite` + `@google/genai` (`@sveltejs/adapter-node`), targeting Node >= 22.13.

## Hard Rules & Invariants

1. **Never clamp, smooth away, or zero-fill an air-quality reading.** Missing data stays `null` (`—` in UI). Readings above 300 or 500 µg/m³ render as measured (`src/lib/aqi.ts`).
2. **Keep grading metadata off the wire.** `POST /api/step1` and `POST /api/step2` never return numeric `score` or `internal_notes` to the browser; those belong exclusively in `/admin`.
3. **Copywriting & style rules (enforced automatically by `tests/protocol.test.ts`):**
   - Never use unspaced em dashes. Either avoid em dashes or put spaces on both sides (` — `).
   - Never label the progress HUD or UI as `"taste check"`.
   - Never mention PAQI team size or hiring headcount numbers.
   - Always refer to `khalido.dev` (placed last in `CRAFT_REFERENCES`, folded with `kotools`) rather than using a full personal name.
4. **Server-enforced gates, URL safety & full persistence.**
   - Step 02 requires an HMAC-signed `session_token` (`kind: 'step1'`). Step 03 requires either a Step 02-unlocked session or an approved shortlist `ticket`, enforces the 230-word hard ceiling, and checks `%PDF-` magic bytes on the server.
   - All candidate-supplied external URLs must pass `safeExternalHttpUrl` (`src/lib/url.ts`), and server-side link previews must go through the DNS-rebinding-pinned `urlcheck.ts` unfurler.
   - Partial inputs and Step 01 attempts auto-save continuously without overwriting completed submissions.
5. **Icon imports.** Import icons directly from `@lucide/svelte/icons/<icon-name>` — never from the `@lucide/svelte` barrel export (which pulls 4,500+ modules into Vite transforms).
6. **Gemini SDK.** Use `@google/genai` Interactions API (`ai.interactions.create` with `gemini-4-hydrogen` and `store: false`), never deprecated `generateContent` or `gemini-2.x` models.

## Knowledge Base (`docs/`)

- `docs/README.md` — Project overview, PAQI ecosystem map, and editorial voice.
- `docs/architecture.md` — 3-step funnel, SQLite schema (`candidates` & `visits`), zero-dependency telemetry, and curiosity signals (`WARONSMOG`, DevTools, Slide `00`).
- `docs/security.md` — Threat model, SSRF/DNS-rebinding defenses, CSP, proxy IP resolution, and production `ADMIN_TOKEN` fail-closed rules.
- `docs/deployment.md` — Production hosting playbook (Cloudflare Edge + Zero Trust Access + persistent `/data` container vs. Cloudflare Workers + D1 + R2).

## Rebuild Verification Protocol

Run `npm run verify` before every commit or deploy (`svelte-check --fail-on-warnings && vitest run && vite build`):

```bash
npm run verify
```
