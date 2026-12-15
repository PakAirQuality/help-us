import type { RequestEvent } from '@sveltejs/kit';
import { detectIpVersion, isPrivateOrReservedIp, stripIpv6Brackets } from './urlcheck';

function normalizeIpCandidate(raw: string | null | undefined): string | null {
	if (!raw) return null;
	const cleaned = stripIpv6Brackets(raw.trim());
	return detectIpVersion(cleaned) !== 0 ? cleaned : null;
}

/**
 * Resolves the client IP for rate limiting and daily-salted visit hashes.
 *
 * Security model:
 * - If the direct TCP peer is a PUBLIC IP, we ignore X-Forwarded-For / CF-Connecting-IP
 *   so external callers cannot spoof headers to bypass rate limits.
 * - If running behind Cloudflare Workers / a private reverse proxy, we prefer
 *   CF-Connecting-IP, Fly-Client-IP, or the rightmost public hop in X-Forwarded-For.
 */
export function getClientIp(event: Pick<RequestEvent, 'request' | 'getClientAddress'>): string {
	let peerIp: string | null = null;
	try {
		peerIp = normalizeIpCandidate(event.getClientAddress());
	} catch {
		peerIp = null;
	}

	const envTrustProxy =
		typeof process !== 'undefined' &&
		(process.env?.TRUST_PROXY === '1' || process.env?.TRUST_PROXY === 'true');

	const trustProxyHeaders = envTrustProxy || !peerIp || isPrivateOrReservedIp(peerIp);

	const cfIp = normalizeIpCandidate(event.request.headers.get('cf-connecting-ip'));
	if (cfIp && trustProxyHeaders) return cfIp;

	if (!trustProxyHeaders && peerIp) {
		return peerIp;
	}

	const flyIp = normalizeIpCandidate(event.request.headers.get('fly-client-ip'));
	if (flyIp) return flyIp;

	const xff = event.request.headers.get('x-forwarded-for');
	if (xff) {
		const hops = xff
			.split(',')
			.map((part) => normalizeIpCandidate(part))
			.filter((ip): ip is string => Boolean(ip));
		for (let i = hops.length - 1; i >= 0; i--) {
			if (!isPrivateOrReservedIp(hops[i])) {
				return hops[i];
			}
		}
		if (hops.length > 0) return hops[hops.length - 1];
	}

	return peerIp || cfIp || 'local';
}

export function isHttpsRequest(url: URL, headers: Headers): boolean {
	if (url.protocol === 'https:') return true;
	const proto = headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
	return proto === 'https';
}
