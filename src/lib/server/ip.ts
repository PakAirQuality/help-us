import type { RequestEvent } from '@sveltejs/kit';
import { isIP } from 'node:net';
import { isPrivateOrReservedIp, stripIpv6Brackets } from './urlcheck';

function normalizeIpCandidate(raw: string | null | undefined): string | null {
	if (!raw) return null;
	const cleaned = stripIpv6Brackets(raw.trim());
	return isIP(cleaned) !== 0 ? cleaned : null;
}

/**
 * Resolves the client IP for rate limiting and daily-salted visit hashes.
 *
 * Security model:
 * - If the direct TCP peer is a PUBLIC IP, we ignore X-Forwarded-For / CF-Connecting-IP
 *   so external callers cannot spoof headers to bypass rate limits.
 * - If the direct TCP peer is a private/loopback reverse proxy (Cloudflare tunnel,
 *   Fly/Railway/Cloud Run ingress, Docker bridge, Nginx), we read CF-Connecting-IP,
 *   Fly-Client-IP, or the rightmost public hop in X-Forwarded-For.
 */
export function getClientIp(
	event: Pick<RequestEvent, 'request' | 'getClientAddress'>
): string {
	let peerIp: string | null = null;
	try {
		peerIp = normalizeIpCandidate(event.getClientAddress());
	} catch {
		peerIp = null;
	}

	const trustProxyHeaders =
		process.env.TRUST_PROXY === '1' ||
		process.env.TRUST_PROXY === 'true' ||
		!peerIp ||
		isPrivateOrReservedIp(peerIp);

	if (!trustProxyHeaders && peerIp) {
		return peerIp;
	}

	const cfIp = normalizeIpCandidate(event.request.headers.get('cf-connecting-ip'));
	if (cfIp) return cfIp;

	const flyIp = normalizeIpCandidate(event.request.headers.get('fly-client-ip'));
	if (flyIp) return flyIp;

	const xff = event.request.headers.get('x-forwarded-for');
	if (xff) {
		const hops = xff
			.split(',')
			.map((part) => normalizeIpCandidate(part))
			.filter((ip): ip is string => Boolean(ip));
		// Walk right-to-left and pick the first non-private hop appended by the trusted edge proxy
		for (let i = hops.length - 1; i >= 0; i--) {
			if (!isPrivateOrReservedIp(hops[i])) {
				return hops[i];
			}
		}
		if (hops.length > 0) return hops[hops.length - 1];
	}

	return peerIp || 'local';
}

export function isHttpsRequest(url: URL, headers: Headers): boolean {
	if (url.protocol === 'https:') return true;
	const proto = headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
	return proto === 'https';
}
