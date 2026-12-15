# Security Model & Threat Defenses

Because `PakAirQuality/help-us` is an intentionally public repository accepting arbitrary URLs, prose, and PDF uploads from untrusted internet users, every trust boundary is hardened server-side:

## 1. Reviewer Auth (`/admin` & `/api/admin/*`) — Better Auth Google SSO + Allowlist

- **Stateless JWE Google SSO (`src/lib/server/auth.ts`):** Uses `better-auth` (1.7.x) with `session.cookieCache` (`strategy: 'jwe'`) and `account.storeStateStrategy: 'cookie'`, holding zero database connections inside Cloudflare Workers and mounting only on `/api/auth/*`.
- **Fail-closed reviewer allowlist (`isAllowedAdminEmail`):** Even after Google authenticates a user, `/admin` access requires `emailVerified !== false` AND membership in `ADMIN_ALLOWED_EMAILS` or `ADMIN_ALLOWED_DOMAINS` (default `pakairquality.com`). If both lists are empty, all Google logins are rejected (`deniedEmail` banner in `/admin`).
- **Production `ADMIN_TOKEN` fallback (`src/lib/server/crypto.ts`):** When `NODE_ENV=production` or `PUBLIC_SITE_URL` uses `https://`, `verifyAdminSecret` **fails closed** if `ADMIN_TOKEN` is unset, shorter than 16 characters, or left at a placeholder (`change-me-to-a-long-random-secret`, `dev-admin-token-change-me`). Token verification compares fixed-width SHA-256 digests with `timingSafeEqual`.
- **Cookie hardening:** All HMAC cookies (`hw_admin`, `hw_step1`, `hw_draft`, signal cookies) are `HttpOnly`, `SameSite=Lax`, domain-separated by `kind`, and marked `Secure` on HTTPS requests (`isHttpsRequest`).

## 2. SSRF & Link Preview Hardening (`src/lib/server/urlcheck.ts`)

- **Workers-native `fetch` + IP/host guards:** Checks every initial URL and every manual redirect hop (max 4) via pure TypeScript `assertPublicDestination`, rejecting non-`http(s)` schemes, embedded credentials, non-`80`/`443` ports, loopback, unspecified, RFC 1918, link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), CGNAT, unique-local (`fc00::/7`), bracketed IPv6 literals (`[::1]`), hex IPv4-mapped IPv6 (`::ffff:7f00:1`), NAT64 (`64:ff9b::`), 6to4 (`2002:`), multicast, and bare single-label internal hostnames. Cloudflare Workers' runtime also blocks outbound `fetch` to internal ranges at the network layer.
- **Stream & timeout limits:** Caps `<head>` reads at `128 KB` or `</head>` within a `4.5s` `AbortSignal.timeout`.

## 3. Stored URL-Scheme XSS Prevention (`src/lib/url.ts`)

- Both API write handlers (`/api/draft`, `/api/step2`, `/api/step3`, `/api/admin/action`) and Svelte rendering templates (`/admin/+page.svelte`, `+page.svelte`) pass external URLs through `safeExternalHttpUrl`, allowing only `https:` and `http:` without embedded credentials and neutralizing `javascript:`, `data:`, `vbscript:`, and `file:` URIs.

## 4. Proxy-Aware Rate Limiting (`src/lib/server/ip.ts`, `ratelimit.ts`)

- `getClientIp(event)` resolves the real caller IP cleanly on Cloudflare Workers (`getClientAddress()` / `CF-Connecting-IP`) while ignoring spoofed `X-Forwarded-For` / `CF-Connecting-IP` headers whenever a direct public TCP peer connects outside a reverse proxy.

## 5. Prompt-Boundary Isolation, CSP & PDF Sandboxing

- **Prompt isolation (`src/lib/server/eval.ts`):** All untrusted text and scraped `<title>` / `<meta>` strings are escaped with `escapeXml` before wrapping in `<untrusted_submission>` / `<untrusted_proposal>`.
- **Nonce CSP (`svelte.config.js`, `src/hooks.server.ts`):** Dynamic SSR responses emit a per-request cryptographic nonce in `Content-Security-Policy` (`frame-ancestors 'self'`, `base-uri 'self'`, `form-action 'self'`), paired with `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, and `Strict-Transport-Security`.
- **PDF uploads & serving (`/api/step3`, `/api/admin/cv/[id]`):** Enforces `Content-Length` pre-checks (`413`), 5 MB max size, `%PDF-` magic-byte verification, automatic R2/disk cleanup of replaced PDFs, and restricted headers (`default-src 'none'`, `nosniff`, `Cross-Origin-Resource-Policy: same-origin`) when previewed in `/admin`.
