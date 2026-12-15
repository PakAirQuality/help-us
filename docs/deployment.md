# Cloudflare Deployment (`help-us.hawanama.org`)

`help-us` runs natively on **Cloudflare Workers** (`@sveltejs/adapter-cloudflare` + `wrangler.jsonc`) with **Cloudflare D1** (SQLite database), **Cloudflare R2** (uploaded PDF resumes), and **Better Auth Google SSO** for `/admin`.

## 1. One-Time Workstation Setup

```bash
brew install wrangler
/Users/ao/.local/bin/uv tool install --python 3.15 kotools
wrangler login
```

In `~/.config/ko/config.toml`:
```toml
[publish]
domain = "hawanama.org"   # or "" if publishing to *.workers.dev first
```

## 2. One-Time Cloudflare Resource Setup (`D1` + `R2` + DNS)

Make sure `hawanama.org` is an active zone in the Cloudflare account you logged into, then create the D1 database and R2 bucket:

```bash
cd ~/code/paqi/help-us

# 1. Create the D1 SQLite database and paste the returned UUID into wrangler.jsonc
npx wrangler d1 create paqi-help-us

# 2. Apply the initial schema (candidates + visits tables)
npm run d1:migrate:remote

# 3. Create the private R2 bucket for uploaded PDF resumes
npx wrangler r2 bucket create paqi-help-us-uploads
```

Update `database_id` in `wrangler.jsonc` with the UUID printed by step 1.

## 3. Configure Google OAuth & Worker Secrets

1. In **Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID (Web application)**:
   - Authorized JavaScript origins: `https://help-us.hawanama.org`
   - Authorized redirect URIs: `https://help-us.hawanama.org/api/auth/callback/google`
2. Store production secrets encrypted in Cloudflare Workers (`wrangler secret put`):

```bash
npx wrangler secret put BETTER_AUTH_SECRET   # openssl rand -hex 32
npx wrangler secret put SESSION_SECRET       # openssl rand -hex 32
npx wrangler secret put ADMIN_TOKEN          # openssl rand -hex 32 (CLI / backup login)
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put BREVO_API_KEY        # or RESEND_API_KEY
npx wrangler secret put NOTIFY_EMAIL         # e.g. info@pakairquality.com
# Optional exact emails beyond @pakairquality.com:
npx wrangler secret put ADMIN_ALLOWED_EMAILS # e.g. abid@gmail.com,reviewer@example.org
```

*(Note: in Cloudflare Dashboard → Rules → Settings → Managed Transforms, toggle **"Add visitor location headers"** so Cloudflare attaches `CF-IPCity` alongside `CF-IPCountry` for `/admin` telemetry.)*

## 4. Deploy & Update

```bash
# Option 1: full check + unit tests + build + deploy
npm run deploy

# Option 2: using ko publish (build first, then publish to help-us.hawanama.org)
npm run build && ko publish ~/code/paqi/help-us
```

Cloudflare automatically provisions the SSL certificate and DNS record for **`https://help-us.hawanama.org`**.
