/**
 * Validates that an untrusted URL string uses an explicit http(s) scheme
 * without embedded credentials, neutralizing javascript:, data:, file:, or vbscript: URIs.
 */
export function safeExternalHttpUrl(raw: unknown, maxLen = 500): string | null {
	if (typeof raw !== 'string') return null;
	const trimmed = raw.trim();
	if (!trimmed || trimmed.length > maxLen) return null;
	try {
		const parsed = new URL(trimmed);
		if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
		if (parsed.username || parsed.password) return null;
		if (!parsed.hostname) return null;
		return parsed.toString();
	} catch {
		return null;
	}
}

const DOMAIN_LIKE_RE = /^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}(?:[/:?#].*)?$/;
const HAS_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/**
 * Normalizes human-entered external URLs: accepts bare host/path inputs
 * like "github.com/user" or "linkedin.com/in/user" by prepending "https://",
 * while still rejecting non-http schemes and credentialed URLs.
 */
export function normalizeUserUrl(raw: unknown, maxLen = 500): string | null {
	if (typeof raw !== 'string') return null;
	const trimmed = raw.trim();
	if (!trimmed || trimmed.length > maxLen) return null;

	let candidate = trimmed;
	if (!/^https?:\/\//i.test(candidate)) {
		if (HAS_SCHEME_RE.test(candidate)) return null;
		if (!DOMAIN_LIKE_RE.test(candidate)) return null;
		candidate = `https://${candidate}`;
	}

	const valid = safeExternalHttpUrl(candidate, maxLen);
	if (!valid) return null;
	try {
		const u = new URL(valid);
		if (!u.hostname.includes('.') || u.hostname.endsWith('.')) return null;
		return valid;
	} catch {
		return null;
	}
}
