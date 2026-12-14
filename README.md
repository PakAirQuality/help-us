# help-us — Pakistan Air Quality Initiative (PAQI) / Hawanama

Open-source technical brief and 3-step recruitment application for builders joining the **[Pakistan Air Quality Initiative (PAQI)](https://pakairquality.com)** and **[Hawanama](https://hawanama.org)** — working across geospatial AI, multispectral satellite remote sensing, SLCP tracking (black carbon & methane), near-real-time atmospheric modelling, receipt-verified scientific tools, and visual science storytelling.

## Why this repository is public

Most hiring portals hide behind vendor forms and keyword filters. Our codebase, evaluator prompts, and data invariants are public on purpose:

1. **Step 01 (`POST /api/step1` + `POST /api/preview`)** — As each URL is pasted, an SSRF-guarded OpenGraph unfurler (`src/lib/server/urlcheck.ts`) previews its social card image and title. Submitting verifies all three links via `@google/genai` (`gemini-4-hydrogen`) and mints an HMAC-SHA256 `session_token` unlocking Step 02.
2. **Step 02 (`POST /api/step2`)** — Open-ended two-part prompt on what the applicant would love to explore around air/environmental data (or a sharp project they have already built) and how they verify their work, followed by their primary craft lens. Unlocks Step 03 inline on the same page.
3. **Step 03 — Human in the loop & Candidate Pool (`POST /api/step3` + `/admin`):** Completed directly on the page (~200-word note on why air pollution with 230-word hard ceiling, work/portfolio URL, and `%PDF-`-verified CV ≤ 5 MB). Every completed dossier lands in `/admin` — a long-term candidate pool with timestamps, inline & downloadable PDF resumes, pool stages (`shortlist`, `keep in pool`, `interviewing`, `hired`), reviewer notes, search, CSV/JSON export, and 1-click shortlist follow-up question links (`/?ticket=<uuid>`) answered on the same page.

Every entry is auto-saved continuously to `localStorage` and synced via `POST /api/draft` into SQLite so partial work is never lost. Plain Markdown endpoints `/index.md` and `/llms.txt` (or `curl -H "Accept: text/markdown" /`) serve the live brief directly.

## Stack

- **Frontend:** Svelte 5 (runes) + SvelteKit + Tailwind CSS v4 (`JetBrains Mono Variable`, `khalido.dev` One Dark `#1b1f27` / Warm Paper `#fafaf7` tokens), an interactive `2016 → 2026` block sine-wave visualizer (`BlockWave.svelte`), `2011 → 2026` exponential shift charts (`ExponentialCharts.svelte`), inline OpenGraph social link cards (`LinkPreviewCard.svelte`), xkcd popover (`XkcdPopover.svelte`), and a keyboard-navigable 8-slide narrative deck (`←/→`, `G`, `N`, `T`, `F`).
- **Storage & Zero-Dependency Telemetry:** Node.js built-in `node:sqlite` (`DatabaseSync`, WAL mode — zero native C++ addon compilation) + local `DATA_DIR` (`./data/help-us.db` and `./data/uploads/`). Includes a built-in, privacy-first visitor and funnel tracker (`src/lib/server/analytics.ts`) using daily-rotating salted hashes (`node:crypto`, zero cookies or external scripts, raw IPs never stored) and automatic `CF-IPCountry` / `CF-IPCity` geo attribution behind Cloudflare.
- **Evaluators:** `@google/genai` Interactions API (`gemini-4-hydrogen`, structured JSON `response_format`, prompt-injection isolated). Falls back to deterministic URL and specificity checks when `GEMINI_API_KEY` is unset so local development works out of the box.

## Running locally

Requires **Node.js >= 22.13** (tested on Node 26).

```bash
cp .env.example .env
npm install
npm run dev
```

Single-command rebuild verification (runs typecheck with `--fail-on-warnings`, invariant & lifecycle tests, and production bundle build — also enforced automatically inside `Dockerfile`):

```bash
npm run verify
```

## Repository Structure

Lives locally at `~/code/paqi/help-us` and syncs with `PakAirQuality/help-us`:

- [`AGENTS.md`](./AGENTS.md) — Rules, copywriting & data invariants, and rebuild verification protocol.
- [`docs/`](./docs/README.md) — What the project knows: [`architecture.md`](./docs/architecture.md), [`security.md`](./docs/security.md), and [`deployment.md`](./docs/deployment.md).

## Docker & Production Deployment

Because the app uses `node:sqlite` (WAL mode) and stores uploaded PDF resumes under `DATA_DIR=/data`, run the container on a host with a persistent `/data` volume (Fly.io, Railway, or a Linux VPS) behind **Cloudflare DNS (proxied)** + **Cloudflare Zero Trust Access** on `/admin*` and `/api/admin*`:

```bash
docker build -t paqi-help-us .
docker run --rm -p 3000:3000 --env-file .env -v "$(pwd)/data:/data" paqi-help-us
```

## Licence

Code: [MIT](./LICENSE). Air-quality data published by PAQI / Hawanama: CC BY 4.0.
