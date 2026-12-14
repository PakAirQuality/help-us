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
