# Architecture & Data Flow

## 1. Progressive 3-Step On-Page Funnel

All three stages live on `/` (`src/routes/+page.svelte`) with continuous `localStorage` + D1 SQLite draft persistence (`POST /api/draft`) so applicants never lose partial work:

1. **Step 01 — What you read (`POST /api/preview` + `POST /api/step1`):**
   - Pasting a URL triggers `POST /api/preview`, which unfurls OpenGraph / Twitter social card metadata via `src/lib/server/urlcheck.ts` (with GitHub and YouTube deterministic image fallbacks and a 15-minute memory cache).
   - Submitting 3 distinct links + 1-sentence explanations verifies live reachability, runs `evaluateStep1Links` (`gemini-4-hydrogen`, `thinking_level: 'low'`, deterministic fallback when `GEMINI_API_KEY` is unset), saves the attempt (`STEP1_PASSED` or `STEP1_FAILED`), and mints an HMAC-SHA256 `hw_step1` session token unlocking Step 02.
2. **Step 02 — What you'd build (`POST /api/step2`):**
   - Open-ended two-part prompt: (a) an air/environmental problem, model, tool, or visual story to explore with PAQI *or* a concrete project already built (12–150 words), and (b) approach and verification plan (15–200 words), followed by a 5-option craft lens selector.
   - Runs `evaluateStep2Proposal` in the background (storing internal triage notes exclusively for `/admin`), sets status `STEP2_PASSED`, and immediately unlocks Step 03 inline on the same page.
3. **Step 03 — Human in the loop (`POST /api/step3`):**
   - Completed right on the page: ~200-word note on *why air pollution, and why you?* (50–230 word server-enforced cap), name, `http(s)` portfolio/GitHub URL, email, optional reference, and `%PDF-`-verified CV (≤ 5 MB, saved to Cloudflare R2 bucket `UPLOADS` via `src/lib/server/storage.ts`).
   - Transitions candidate to `COMPLETED` in `/admin` and notifies `NOTIFY_EMAIL` via Brevo or Resend HTTP API (console fallback in dev).
   - **Shortlist Follow-Up Loop (`/?ticket=<uuid>`):** From `/admin`, a PAQI reviewer can type a custom follow-up question and click send/copy link. Opening `/?ticket=<uuid>` unlocks a clean follow-up reply box directly on `/` without requiring the candidate to re-upload their CV.

## 2. Attention-to-Detail & Curiosity Signals

None of these signals are required to apply, and none block progression — they simply surface high-curiosity builders in `/admin` and CSV/JSON exports:

| Signal Column | `/admin` Badge | How Triggered |
| :--- | :--- | :--- |
| `used_secret_code` | `[★ WARONSMOG]` | Applicant reads raw HTML source (`src/app.html` or `#apply` `<template>`) and pastes `WARONSMOG` anywhere in their application (`src/lib/signals.ts`). |
| `inspected_devtools` | `[peeked under the hood]` | Applicant runs `await hawanama.inspect()` in browser DevTools console (`POST /api/inspect` → `hw_inspect` cookie). |
| `found_deck_egg` | `[found deck trace]` | Applicant presses `←` while on Slide `01 / 08` to open Hidden Slide `00 / 08 · Raw Trace` (`POST /api/deck-egg` → `hw_deck_egg` cookie). |
| `cleared_sky` | `[cleared the sky]` | Applicant toggles the live AQI badge or wave to preview the WHO clean-air horizon (`POST /api/sky` → `hw_sky` cookie). |
| `opened_notes` | `[notes (N)]` | Applicant opens speaker notes (`N`) on the 8-slide presentation. |

## 3. Dual-Runtime D1 + R2 Storage (`sql.ts` & `storage.ts`)

- **Cloudflare Workers (`platform.env`):** Uses bound **Cloudflare D1** (`DB` binding, schema managed via `migrations/0001_init.sql`) and **Cloudflare R2** (`UPLOADS` binding) asynchronously across all endpoints. Analytics writes in `hooks.server.ts`, `/index.md`, and `/llms.txt` run via `ctx.waitUntil(...)` so they add zero response latency.
- **Node Unit Tests (`vitest`):** When `platform.env.DB` / `UPLOADS` are absent, `src/lib/server/sql.ts` and `src/lib/server/storage.ts` lazily import `node:sqlite` + `node:fs/promises` using computed dynamic specifiers (so Wrangler/Rollup never bundles Node-only modules into the Worker).
- **Schema (`candidates` & `visits`):** See `migrations/0001_init.sql` for columns and indexes. `visits` tracks daily-salted `visitor_hash` (raw IPs never stored), `kind` (`page` | `markdown` | `bot`), `source` (`?ref=` / `utm_source` or normalized HTTP `Referer`), `country` / `city` (from `CF-IPCountry` / `CF-IPCity`), and `device`, with a 60-second deduplication window.

## 4. Machine-Readable Brief (`/index.md` & `/llms.txt`)

`GET /index.md`, `GET /llms.txt`, and `curl -H "Accept: text/markdown" /` render a clean Markdown edition of the live brief (including current Hawanama city PM2.5 telemetry) via `src/lib/server/markdown.ts`.
