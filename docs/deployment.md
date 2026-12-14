# Production Hosting & `/admin` Operations

## 1. Where to Host (Cloudflare Architecture Options)

`help-us` stores candidate records and visitor analytics in `node:sqlite` (`DATA_DIR/help-us.db`, WAL mode) and saves uploaded PDF resumes in `DATA_DIR/uploads/*.pdf`.

### Option A — Cloudflare Edge + Single Docker Container (Zero Code Changes, Recommended)

Keep **Cloudflare** in front (DNS, CDN/WAF, `CF-IPCountry` / `CF-IPCity` geo headers, and **Cloudflare Zero Trust Access** on `/admin`) while running the included `Dockerfile` on a container host with a persistent `/data` volume:

1. **Fly.io (~$3–5/mo, real block storage for SQLite WAL):**
   - Region `sin` (Singapore) or `bom` (Mumbai), 1 GB persistent volume mounted at `/data`, `min_machines_running = 1` (single writer for SQLite).
2. **Railway (~$5/mo, push-to-deploy from GitHub):**
   - Connect `PakAirQuality/help-us`, attach a Railway Volume mounted at `/data`, set env vars, and every push to `main` runs `npm run verify` inside `Dockerfile` before going live.
3. **Existing PAQI Linux VM:**
   ```bash
   docker build -t paqi-help-us .
   docker run -d --restart unless-stopped \
     -p 127.0.0.1:3000:3000 \
     --env-file .env \
     -v /var/lib/paqi-help-us:/data \
     paqi-help-us
   ```
   *(Note on Google Cloud Run: while Hawanama's stateless API runs on Cloud Run, SQLite WAL locking should use real block storage like Fly.io, Railway, or a VM rather than a GCS FUSE bucket mount.)*

### Option B — 100% Serverless Cloudflare Workers + D1 + R2 (Optional Future Port)

Standard Cloudflare Pages/Workers do not have a local POSIX disk for `node:sqlite` or `/data/uploads/*.pdf`. If PAQI ever wants zero containers to run, swap `@sveltejs/adapter-node` for `@sveltejs/adapter-cloudflare`, bind a **Cloudflare D1** database (serverless SQLite) for `candidates` + `visits`, and bind a **Cloudflare R2** bucket for PDF resumes.

## 2. Cloudflare DNS & Visitor Location Headers

1. Point `join.hawanama.org` (or `help.pakairquality.com`) to your container host with **Proxy status: Proxied (orange cloud)**.
2. In Cloudflare Dashboard → **Rules → Settings (Managed Transforms)**, enable **"Add visitor location headers"** so Cloudflare sends both `CF-IPCountry` and `CF-IPCity` to the built-in `/admin` visitor tracker.

## 3. Locking Down `/admin` (Two Independent Layers)

1. **Edge Layer — Cloudflare Zero Trust Access (Free up to 50 users):**
   - In Cloudflare **Zero Trust → Access → Applications → Add an application → Self-hosted**, protect:
     - `join.hawanama.org/admin*`
     - `join.hawanama.org/api/admin*`
   - Add an **Allow** policy permitting only `@pakairquality.com` (Google Workspace SSO or email OTP). Public traffic never reaches `/admin`, while `/` and `/api/step1..3` remain open to applicants.
2. **Application Layer — `ADMIN_TOKEN` + `SESSION_SECRET`:**
   - Generate two independent 32-byte secrets (`openssl rand -hex 32`) and configure:
     - `NODE_ENV=production`
     - `PUBLIC_SITE_URL=https://join.hawanama.org`
     - `ADMIN_TOKEN=<64-hex-chars-1>`
     - `SESSION_SECRET=<64-hex-chars-2>`
     - `GEMINI_API_KEY=<key>`
     - `NOTIFY_EMAIL=info@pakairquality.com` + `BREVO_API_KEY` (or `SMTP_*`)

## 4. Backups & Exports

- All persistent state lives in `/data/help-us.db` and `/data/uploads/*.pdf`.
- From `/admin`, click **`export CSV ↓`** or **`JSON ↓`** (`/api/admin/export`) at any time to download the complete candidate pool snapshot.
