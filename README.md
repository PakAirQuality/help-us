# help-us — Pakistan Air Quality Initiative (PAQI) / Hawanama

Open-source technical brief and 3-step recruitment application for builders joining the **[Pakistan Air Quality Initiative (PAQI)](https://pakairquality.com)** and **[Hawanama](https://hawanama.org)** — working across geospatial AI, multispectral satellite remote sensing, SLCP tracking (black carbon & methane), near-real-time atmospheric modelling, receipt-verified scientific tools, and visual science storytelling.

## Why this repository is public

Most hiring portals hide behind vendor forms and keyword filters. Our codebase, evaluator prompts, and data invariants are public on purpose:

1. **Step 01 (`POST /api/step1` + `POST /api/preview`)** — As each URL is pasted, an SSRF-guarded OpenGraph unfurler (`src/lib/server/urlcheck.ts`) previews its social card image and title. Submitting runs a structured taste check via `@google/genai` (`gemini-4-hydrogen`). Passing mints an HMAC-SHA256 `session_token` unlocking Step 02.
2. **Step 02 (`POST /api/step2`)** — Collects one concrete problem worth tackling on `hawanama.org`, `emissions.hawanama.org`, `reports.hawanama.org`, or `pakairquality.com` alongside a proposed build/verification plan and work URL. Drops into `/admin` as `PENDING_HUMAN`.
3. **Step 03 — Human in the loop & Candidate Pool (`/admin` → `/?ticket=<uuid>`):** A human at PAQI reviews proposals in `/admin`, optionally writes a personal follow-up question, and approves a signed `/?ticket=<uuid>` magic link (sent via Brevo, SMTP, or local console fallback) where the candidate replies, submits a strict ~200-word note (230-word hard ceiling), and uploads a PDF CV (`%PDF-` header verified, ≤ 5 MB). `/admin` serves as a long-term candidate pool archive with application/completion timestamps, inline & downloadable PDF resumes, pool stages (`shortlist`, `keep in pool`, `interviewing`, `hired`), reviewer notes, search, and CSV/JSON export (`/api/admin/export`).

Every entry is auto-saved continuously to `localStorage` and synced via `POST /api/draft` into SQLite so partial work is never lost. Plain Markdown endpoints `/index.md` and `/llms.txt` (or `curl -H "Accept: text/markdown" /`) serve the live brief directly.

## Stack

- **Frontend:** Svelte 5 (runes) + SvelteKit + Tailwind CSS v4 (`JetBrains Mono Variable`, `khalido.dev` One Dark `#1b1f27` / Warm Paper `#fafaf7` tokens), an interactive `2016 → 2026` block sine-wave visualizer (`BlockWave.svelte`), `2011 → 2026` exponential shift charts (`ExponentialCharts.svelte`), inline OpenGraph social link cards (`LinkPreviewCard.svelte`), xkcd popover (`XkcdPopover.svelte`), and a keyboard-navigable 8-slide narrative deck (`←/→`, `G`, `N`, `T`, `F`).
- **Storage:** Node.js built-in `node:sqlite` (`DatabaseSync`, WAL mode — zero native C++ addon compilation) + local `DATA_DIR` (`./data/help-us.db` and `./data/uploads/`).
- **Evaluators:** `@google/genai` Interactions API (`gemini-4-hydrogen`, structured JSON `response_format`, prompt-injection isolated). Falls back to deterministic URL and specificity checks when `GEMINI_API_KEY` is unset so local development works out of the box.

## Running locally

Requires **Node.js >= 22.13** (tested on Node 26).

```bash
cp .env.example .env
npm install
npm run dev
```

Type-check, test, and build:

```bash
npm run check
npm test
npm run build
node build
```

## Docker

```bash
docker build -t paqi-help-us .
docker run --rm -p 3000:3000 --env-file .env -v "$(pwd)/data:/data" paqi-help-us
```

## Licence

Code: [MIT](./LICENSE). Air-quality data published by PAQI / Hawanama: CC BY 4.0.
