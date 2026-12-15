# help-us — Pakistan Air Quality Initiative (PAQI) / Hawanama

Open-source technical brief, interactive 8-slide presentation, and 3-step recruitment application for builders joining the **[Pakistan Air Quality Initiative (PAQI)](https://pakairquality.com)** and **[Hawanama](https://hawanama.org)** (`https://help-us.hawanama.org`) — working across geospatial AI, multispectral satellite remote sensing, SLCP tracking (black carbon & methane), near-real-time atmospheric modelling, receipt-verified scientific tools, and visual science storytelling.

## Why this repository is public

Most hiring portals hide behind vendor forms and keyword filters. Our codebase, evaluator prompts, and data invariants are public on purpose:

1. **Step 01 (`POST /api/step1` + `POST /api/preview`)** — As each URL is pasted, an SSRF-guarded OpenGraph unfurler (`src/lib/server/urlcheck.ts`) previews its social card image and title. Submitting verifies all three links via `@google/genai` (`gemini-4-hydrogen`) and mints an HMAC-SHA256 `session_token` unlocking Step 02.
2. **Step 02 (`POST /api/step2`)** — Open-ended two-part prompt on what the applicant would love to explore around air/environmental data (or a sharp project they have already built) and how they verify their work, followed by their primary craft lens. Unlocks Step 03 inline on the same page.
3. **Step 03 — Human in the loop & Candidate Pool (`POST /api/step3` + `/admin`):** Completed directly on the page (~200-word note on why air pollution with 230-word hard ceiling, work/portfolio URL, and `%PDF-`-verified CV ≤ 5 MB). Every completed dossier lands in `/admin` — protected by **Better Auth Google SSO** (with `ADMIN_TOKEN` fallback) — offering a long-term candidate pool with timestamps, inline & downloadable R2 PDF resumes, pool stages (`shortlist`, `keep in pool`, `interviewing`, `hired`), reviewer notes, search, CSV/JSON export, built-in visitor telemetry, and 1-click shortlist follow-up question links (`/?ticket=<uuid>`).

Every entry is auto-saved continuously to `localStorage` and synced via `POST /api/draft` into Cloudflare D1 (SQLite) so partial work is never lost. Plain Markdown endpoints `/index.md` and `/llms.txt` (or `curl -H "Accept: text/markdown" /`) serve the live brief directly.

## Stack

- **Frontend:** Svelte 5 (runes) + SvelteKit + Tailwind CSS v4 (`JetBrains Mono Variable`, `khalido.dev` One Dark `#1b1f27` / Warm Paper `#fafaf7` tokens), an interactive `2016 → 2026` block sine-wave visualizer (`BlockWave.svelte`), `2011 → 2026` exponential shift charts (`ExponentialCharts.svelte`), inline OpenGraph social link cards (`LinkPreviewCard.svelte`), xkcd popover (`XkcdPopover.svelte`), and a keyboard-navigable 8-slide narrative deck (`←/→`, `G`, `N`, `T`, `F`).
- **Hosting, Storage & Telemetry:** Cloudflare Workers (`@sveltejs/adapter-cloudflare` + `wrangler.jsonc`) with **Cloudflare D1** SQLite (`candidates` + `visits` tables) and **Cloudflare R2** (`UPLOADS` bucket for PDF resumes), plus an offline `node:sqlite` + local disk fallback for Node unit tests. Built-in privacy-first visitor and funnel telemetry (`src/lib/server/analytics.ts`) reads `CF-IPCountry` / `CF-IPCity` automatically with daily-rotating salted hashes (raw IPs never stored).
- **Auth (`/admin`):** Stateless **Better Auth** (1.7.x, JWE cookie sessions) with Google SSO restricted to `ADMIN_ALLOWED_DOMAINS` / `ADMIN_ALLOWED_EMAILS`, plus an `ADMIN_TOKEN` fallback for dev & CLI exports.
- **Evaluators:** `@google/genai` Interactions API (`gemini-4-hydrogen`, structured JSON `response_format`, XML prompt-boundary escaped). Falls back to deterministic URL and specificity checks when `GEMINI_API_KEY` is unset.

## Running locally

Requires **Node.js >= 22.13** (tested on Node 26).

```bash
cp .env.example .env
npm install
npm run dev
```

Single-command rebuild verification (runs `svelte-check --fail-on-warnings`, Vitest unit & source-guardrail tests, and Cloudflare Workers production bundle build):

```bash
npm run verify
```

## Repository Structure

Lives locally at `~/code/paqi/help-us` and syncs with `PakAirQuality/help-us`:

- [`AGENTS.md`](./AGENTS.md) — Rules, copywriting & data invariants, and rebuild verification protocol.
- [`docs/`](./docs/README.md) — What the project knows: [`architecture.md`](./docs/architecture.md), [`security.md`](./docs/security.md), and [`deployment.md`](./docs/deployment.md).

## Deploying to Cloudflare (`help-us.hawanama.org`)

See [`docs/deployment.md`](./docs/deployment.md) for full one-time setup (`wrangler login`, D1/R2 creation, Google OAuth callback URL, and `npm run deploy` or `ko publish`).

## Licence

Code: [MIT](./LICENSE). Air-quality data published by PAQI / Hawanama: CC BY 4.0.
