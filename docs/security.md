# Security Model & Threat Defenses

Because `PakAirQuality/help-us` is an intentionally public repository accepting arbitrary URLs, prose, and PDF uploads from untrusted internet users, every trust boundary is hardened server-side:

## 1. SSRF & DNS-Rebinding Protection (`src/lib/server/urlcheck.ts`)

- **Socket-pinned DNS verification:** Outbound link previews use Node's built-in `node:http` / `node:https` with a custom socket `lookup` hook (`resolveVerifiedPublicRecords`) that validates every resolved IP address immediately before socket connection — eliminating DNS-rebinding TOCTOU windows between pre-check and connect.
- **Full IPv4 & IPv6 reserved block coverage:** Rejects loopback (`127.0.0.0/8`, `::1`), unspecified (`0.0.0.0/8`, `::`), RFC 1918, link-local & cloud metadata (`169.254.0.0/16`, `fe80::/10`), CGNAT (`100.64.0.0/10`), unique-local (`fc00::/7`), bracketed IPv6 literals (`[::1]`), WHATWG hex IPv4-mapped IPv6 (`::ffff:7f00:1`), NAT64 (`64:ff9b::`), 6to4 (`2002:`), multicast, and bare single-label internal hostnames (`http://redis/`).
- **Port & stream caps:** Only ports `80` and `443` are permitted (preventing port scanning), redirects are followed manually with full verification on each hop (max 4 hops), and decompressed `<head>` reads stop at `</head>` or `128 KB` (neutralizing slow-loris and gzip-bomb payloads) within a hard `4.5s` timeout.

## 2. Stored URL-Scheme XSS Prevention (`src/lib/url.ts`)

- Both API write handlers (`/api/draft`, `/api/step2`, `/api/step3`, `/api/admin/action`) and Svelte rendering templates (`/admin/+page.svelte`, `+page.svelte`) pass external URLs through `safeExternalHttpUrl`, allowing only `https:` and `http:` without embedded credentials and neutralizing `javascript:`, `data:`, `vbscript:`, and `file:` URIs.

## 3. Proxy-Aware Rate Limiting (`src/lib/server/ip.ts`, `ratelimit.ts`)

- `getClientIp(event)` ignores `CF-Connecting-IP` and `X-Forwarded-For` whenever the direct TCP peer is a public IP (preventing client header spoofing to bypass rate limits), and extracts `CF-Connecting-IP`, `Fly-Client-IP`, or the rightmost public hop in `X-Forwarded-For` when behind a local reverse proxy.

## 4. Fail-Closed `/admin` Auth & Constant-Time Digests (`src/lib/server/crypto.ts`)

- In `NODE_ENV=production`, `verifyAdminSecret` **fails closed** (refuses all logins) if `ADMIN_TOKEN` is unset, shorter than 16 characters, or left at a placeholder value (`change-me-to-a-long-random-secret`, `dev-admin-token-change-me`).
- Secret comparison hashes both sides with SHA-256 before `timingSafeEqual`, leaking neither content nor secret length via timing.
- All session/signal cookies are `HttpOnly`, `SameSite=Lax`, HMAC-SHA256 signed with strict `kind` domain separation, and automatically marked `Secure` over HTTPS (`isHttpsRequest`).

## 5. Prompt-Boundary Isolation, CSP & PDF Sandboxing

- **Prompt isolation (`src/lib/server/eval.ts`):** All untrusted text and scraped `<title>` / `<meta>` strings are escaped with `escapeXml` before wrapping in `<untrusted_submission>` / `<untrusted_proposal>`, preventing XML boundary breakouts.
- **Nonce CSP (`svelte.config.js`, `src/hooks.server.ts`):** Dynamic SSR responses emit a per-request cryptographic nonce in `Content-Security-Policy` (`frame-ancestors 'self'`, `base-uri 'self'`, `form-action 'self'`), paired with `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, and `Strict-Transport-Security`.
- **PDF uploads & serving (`/api/step3`, `/api/admin/cv/[id]`):** Enforces `Content-Length` pre-checks (`413`), 5 MB max size, `%PDF-` magic-byte verification, `0o600` disk permissions, automatic cleanup of replaced PDFs, and restricted response headers (`default-src 'none'`, `nosniff`, `Cross-Origin-Resource-Policy: same-origin`) when viewed in `/admin`.
