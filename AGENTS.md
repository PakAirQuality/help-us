# help-us — agent guide

SvelteKit + Tailwind CSS v4 + `node:sqlite` + `@google/genai` (`@sveltejs/adapter-node`).

## Invariants

- **Never clamp, smooth away, or zero-fill an air-quality reading.** Missing data stays `null` (`—` in UI). Readings above 300 or 500 µg/m³ render as measured (`src/lib/aqi.ts`).
- **Keep grading metadata off the wire.** `POST /api/step1` and `POST /api/step2` never return numeric `score` or `internal_notes` to the browser; those belong exclusively in `/admin`.
- **Server-enforced gates.** Step 02 requires an HMAC-signed `session_token` (`kind: 'step1'`) minted by `src/lib/server/crypto.ts`. Step 03 requires an approved `ticket` row in SQLite and enforces the 230-word hard ceiling and `%PDF-` magic-byte check on the server.
- **Untrusted inputs.** Fetched `<title>` / `<meta>` tags and candidate prose are untrusted; `src/lib/server/urlcheck.ts` resolves DNS prior to fetch and rejects private, loopback, link-local, and cloud-metadata IP ranges.
- **Gemini SDK.** Use `@google/genai` Interactions API (`ai.interactions.create` with `gemini-4-hydrogen` and `store: false`), never deprecated `generateContent` or `gemini-2.x` models.

## Layout

- `src/lib/aqi.ts` — PM2.5 bands, US EPA AQI breakpoints (unclamped), WHO multiples.
- `src/lib/links.ts` — Verified PAQI & engineering reading list.
- `src/lib/components/` — `SlideDeck.svelte`, `InversionSim.svelte`, `ExponentialCharts.svelte`, `Confetti.svelte`.
- `src/lib/server/` — `config.ts`, `crypto.ts`, `db.ts`, `eval.ts`, `hawanama.ts`, `mail.ts`, `ratelimit.ts`, `urlcheck.ts`.
- `src/routes/admin/` — Token-gated human review queue (`/admin`).

## Checks

```bash
npm run check
npm test
npm run build
```
