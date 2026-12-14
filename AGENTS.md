# help-us — agent guide

SvelteKit + Tailwind CSS v4 + `node:sqlite` + `@google/genai` (`@sveltejs/adapter-node`).

## Invariants

- **Never clamp, smooth away, or zero-fill an air-quality reading.** Missing data stays `null` (`—` in UI). Readings above 300 or 500 µg/m³ render as measured (`src/lib/aqi.ts`).
- **Keep grading metadata off the wire.** `POST /api/step1` and `POST /api/step2` never return numeric `score` or `internal_notes` to the browser; those belong exclusively in `/admin`.
- **Server-enforced gates & full persistence.** Step 02 requires an HMAC-signed `session_token` (`kind: 'step1'`) minted by `src/lib/server/crypto.ts`. Step 03 requires an approved `ticket` row in SQLite and enforces the 230-word hard ceiling and `%PDF-` magic-byte check on the server. `POST /api/draft` and `upsertStep1Attempt` persist partial drafts and Step 01 attempts without ever overwriting submitted proposals.
- **Untrusted inputs & redirect-safe SSRF guard.** Fetched `<title>` / `<meta>` / OpenGraph tags and candidate prose are untrusted; `src/lib/server/urlcheck.ts` resolves DNS prior to every fetch AND every manual redirect hop, rejecting private, loopback, link-local, CGNAT, and cloud-metadata IP ranges.
- **Gemini SDK.** Use `@google/genai` Interactions API (`ai.interactions.create` with `gemini-4-hydrogen` and `store: false`), never deprecated `generateContent` or `gemini-2.x` models.

## Layout

- `src/lib/aqi.ts` — PM2.5 bands, US EPA AQI breakpoints (unclamped), WHO multiples.
- `src/lib/url.ts` — Shared `http(s)` URL validation helper neutralizing `javascript:` / `data:` / credentialed URIs.
- `src/lib/links.ts` — Verified PAQI references, workflow/craft reading list (`khalido.dev` + `kotools`), and priority-ordered admired organisations (`OWID`, `Climate TRACE`, `Lauri Myllyvirta & CREA`, `IIASA`, `WashU ACAG`, `CAMS`, `Carbon Brief`, `EPIC AQLI`, `State of Global Air`, `OpenAQ`, `ICIMOD`, `AirQo`).
- `src/lib/components/` — `SlideDeck.svelte`, `BlockWave.svelte`, `ExponentialCharts.svelte`, `ApplicationProgress.svelte`, `LinkPreviewCard.svelte`, `XkcdPopover.svelte`, `Confetti.svelte`.
- `src/lib/server/` — `analytics.ts`, `config.ts`, `crypto.ts`, `db.ts`, `eval.ts`, `hawanama.ts`, `ip.ts`, `mail.ts`, `markdown.ts`, `ratelimit.ts`, `urlcheck.ts`.
- `src/routes/admin/` — Token-gated human review queue, candidate pool, and built-in zero-dependency visitor/funnel analytics (`/admin`).

## Rebuild Verification Protocol

Run `npm run verify` before every commit or deploy (runs `svelte-check`, `vitest` unit & source-guardrail tests in `tests/`, and `vite build`):

```bash
npm run verify
```
