import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export interface CheckedUrl {
	url: string;
	normalizedUrl: string;
	reachable: boolean;
	status: number | null;
	botProtected: boolean;
	isBareHomepage: boolean;
	title: string | null;
	description: string | null;
	error: string | null;
}

const GENERIC_ROOT_DOMAINS = new Set([
	'google.com',
	'openai.com',
	'anthropic.com',
	'github.com',
	'youtube.com',
	'x.com',
	'twitter.com',
	'medium.com',
	'substack.com',
	'wikipedia.org',
	'arxiv.org',
	'news.ycombinator.com',
	'reddit.com',
	'linkedin.com'
]);

export function isPrivateOrReservedIp(ip: string): boolean {
	const version = isIP(ip);
	if (version === 4) {
		const parts = ip.split('.').map(Number);
		const [a, b] = parts;
		if (a === 0 || a === 10 || a === 127) return true;
		if (a === 169 && b === 254) return true; // Cloud metadata / link-local
		if (a === 172 && b >= 16 && b <= 31) return true;
		if (a === 192 && b === 168) return true;
		if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
		if (a >= 224) return true; // Multicast & reserved
		return false;
	}
	if (version === 6) {
		const lower = ip.toLowerCase();
		if (lower === '::1' || lower === '::') return true;
		if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local
		if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb'))
			return true; // Link-local
		if (lower.startsWith('::ffff:')) {
			return isPrivateOrReservedIp(lower.slice(7));
		}
		return false;
	}
	return true;
}

function decodeEntities(raw: string): string {
	return raw
		.replace(/&amp;/gi, '&')
		.replace(/&quot;/gi, '"')
		.replace(/&#39;|&apos;/gi, "'")
		.replace(/&lt;/gi, '<')
		.replace(/&gt;/gi, '>')
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/\s+/g, ' ')
		.trim();
}

function extractHeadMeta(html: string): { title: string | null; description: string | null } {
	const titleMatch = html.match(/<title[^>]*>([\s\S]{1,300}?)<\/title>/i);
	const descMatch =
		html.match(
			/<meta[^>]+(?:name|property)=["'](?:description|og:description|twitter:description)["'][^>]+content=["']([^"']{1,400})["']/i
		) ??
		html.match(
			/<meta[^>]+content=["']([^"']{1,400})["'][^>]+(?:name|property)=["'](?:description|og:description|twitter:description)["']/i
		);

	return {
		title: titleMatch?.[1] ? decodeEntities(titleMatch[1]).slice(0, 180) : null,
		description: descMatch?.[1] ? decodeEntities(descMatch[1]).slice(0, 260) : null
	};
}

export async function verifyAndInspectUrl(rawUrl: string): Promise<CheckedUrl> {
	const trimmed = rawUrl.trim();
	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		return {
			url: trimmed,
			normalizedUrl: trimmed,
			reachable: false,
			status: null,
			botProtected: false,
			isBareHomepage: false,
			title: null,
			description: null,
			error: 'Invalid URL syntax (include https://)'
		};
	}

	if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
		return {
			url: trimmed,
			normalizedUrl: trimmed,
			reachable: false,
			status: null,
			botProtected: false,
			isBareHomepage: false,
			title: null,
			description: null,
			error: 'Only http(s) URLs are accepted'
		};
	}

	const host = parsed.hostname.toLowerCase();
	if (
		host === 'localhost' ||
		host.endsWith('.local') ||
		host.endsWith('.internal') ||
		(isIP(host) !== 0 && isPrivateOrReservedIp(host))
	) {
		return {
			url: trimmed,
			normalizedUrl: parsed.toString(),
			reachable: false,
			status: null,
			botProtected: false,
			isBareHomepage: false,
			title: null,
			description: null,
			error: 'Private or loopback hosts are not allowed'
		};
	}

	const cleanHost = host.replace(/^www\./, '');
	const pathDepth = parsed.pathname.replace(/\/+$/, '');
	const isBareHomepage =
		pathDepth === '' && parsed.search === '' && GENERIC_ROOT_DOMAINS.has(cleanHost);

	// Resolve DNS upfront to prevent SSRF to internal networks
	try {
		const records = await lookup(host, { all: true });
		if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
			return {
				url: trimmed,
				normalizedUrl: parsed.toString(),
				reachable: false,
				status: null,
				botProtected: false,
				isBareHomepage,
				title: null,
				description: null,
				error: 'Host resolved to a non-public address'
			};
		}
	} catch {
		return {
			url: trimmed,
			normalizedUrl: parsed.toString(),
			reachable: false,
			status: null,
			botProtected: false,
			isBareHomepage,
			title: null,
			description: null,
			error: `DNS lookup failed for ${host}`
		};
	}

	try {
		const res = await fetch(parsed.toString(), {
			method: 'GET',
			redirect: 'follow',
			signal: AbortSignal.timeout(4500),
			headers: {
				'User-Agent': 'PAQI-HelpUs-LinkChecker/1.0 (+https://pakairquality.com)',
				Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5'
			}
		});

		// Substack, Cloudflare, X, and academic publishers frequently return 401/403/429 to bots.
		// Treat those as live bot-protected hosts rather than dead links.
		if (res.status === 401 || res.status === 403 || res.status === 429) {
			return {
				url: trimmed,
				normalizedUrl: parsed.toString(),
				reachable: true,
				status: res.status,
				botProtected: true,
				isBareHomepage,
				title: null,
				description: null,
				error: null
			};
		}

		if (res.status === 404 || res.status === 410 || res.status >= 500) {
			return {
				url: trimmed,
				normalizedUrl: parsed.toString(),
				reachable: false,
				status: res.status,
				botProtected: false,
				isBareHomepage,
				title: null,
				description: null,
				error: `HTTP ${res.status}`
			};
		}

		const contentType = res.headers.get('content-type') || '';
		if (!contentType.includes('html') && !contentType.includes('xml')) {
			res.body?.cancel().catch(() => {});
			return {
				url: trimmed,
				normalizedUrl: res.url || parsed.toString(),
				reachable: true,
				status: res.status,
				botProtected: false,
				isBareHomepage,
				title: contentType.split(';')[0] || null,
				description: null,
				error: null
			};
		}

		// Stream up to 32 KB — enough for <head> without downloading multi-MB pages
		const reader = res.body?.getReader();
		const chunks: Uint8Array[] = [];
		let total = 0;
		if (reader) {
			while (total < 32_768) {
				const { done, value } = await reader.read();
				if (done || !value) break;
				chunks.push(value);
				total += value.byteLength;
			}
			reader.cancel().catch(() => {});
		}

		const headHtml = Buffer.concat(chunks).toString('utf8');
		const { title, description } = extractHeadMeta(headHtml);

		return {
			url: trimmed,
			normalizedUrl: res.url || parsed.toString(),
			reachable: true,
			status: res.status,
			botProtected: false,
			isBareHomepage,
			title,
			description,
			error: null
		};
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Connection failed';
		return {
			url: trimmed,
			normalizedUrl: parsed.toString(),
			reachable: false,
			status: null,
			botProtected: false,
			isBareHomepage,
			title: null,
			description: null,
			error: msg.includes('aborted') || msg.includes('timeout') ? 'Timed out after 4.5s' : msg
		};
	}
}
