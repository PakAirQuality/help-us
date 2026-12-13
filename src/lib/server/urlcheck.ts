import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export interface CheckedUrl {
	url: string;
	normalizedUrl: string;
	hostname?: string;
	siteName?: string | null;
	reachable: boolean;
	status: number | null;
	botProtected: boolean;
	isBareHomepage: boolean;
	title: string | null;
	description: string | null;
	image?: string | null;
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

const MAX_REDIRECTS = 4;
const MAX_HEAD_BYTES = 131_072; // 128 KB max, stops early at </head>
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;

const inspectCache = new Map<string, { expiresAt: number; value: CheckedUrl }>();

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
		if (
			lower.startsWith('fe8') ||
			lower.startsWith('fe9') ||
			lower.startsWith('fea') ||
			lower.startsWith('feb')
		) {
			return true; // Link-local
		}
		if (lower.startsWith('::ffff:')) {
			return isPrivateOrReservedIp(lower.slice(7));
		}
		return false;
	}
	return true;
}

export function decodeHtmlEntities(raw: string): string {
	return raw
		.replace(/&amp;/gi, '&')
		.replace(/&quot;/gi, '"')
		.replace(/&#39;|&apos;/gi, "'")
		.replace(/&rsquo;|&lsquo;/gi, '’')
		.replace(/&ldquo;|&rdquo;/gi, '”')
		.replace(/&hellip;/gi, '…')
		.replace(/&mdash;/gi, ' — ')
		.replace(/&ndash;/gi, '–')
		.replace(/&nbsp;/gi, ' ')
		.replace(/&bull;|&middot;/gi, '·')
		.replace(/&lt;/gi, '<')
		.replace(/&gt;/gi, '>')
		.replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
			const cp = Number.parseInt(hex, 16);
			return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
		})
		.replace(/&#(\d+);/g, (_, dec) => {
			const cp = Number.parseInt(dec, 10);
			return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
		})
		.replace(/\s+/g, ' ')
		.trim();
}

function isDisallowedHostname(host: string): boolean {
	const lower = host.toLowerCase();
	if (
		!lower ||
		lower === 'localhost' ||
		lower.endsWith('.local') ||
		lower.endsWith('.internal') ||
		lower.endsWith('.localhost')
	) {
		return true;
	}
	if (isIP(lower) !== 0 && isPrivateOrReservedIp(lower)) {
		return true;
	}
	return false;
}

async function assertPublicDestination(target: URL): Promise<string | null> {
	if (target.protocol !== 'https:' && target.protocol !== 'http:') {
		return 'Only http(s) URLs are accepted';
	}
	const host = target.hostname.toLowerCase();
	if (isDisallowedHostname(host)) {
		return 'Private or loopback hosts are not allowed';
	}
	try {
		const records = await lookup(host, { all: true });
		if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
			return 'Host resolved to a non-public address';
		}
		return null;
	} catch {
		return `DNS lookup failed for ${host}`;
	}
}

function sanitizeSocialImageUrl(rawImage: string | null, baseUrl: string): string | null {
	if (!rawImage) return null;
	const cleaned = decodeHtmlEntities(rawImage);
	if (!cleaned || cleaned.length > 1200) return null;
	try {
		const resolved = new URL(cleaned, baseUrl);
		if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null;
		if (isDisallowedHostname(resolved.hostname)) return null;
		return resolved.toString();
	} catch {
		return null;
	}
}

function fallbackSocialImageForUrl(target: URL): string | null {
	const host = target.hostname.toLowerCase().replace(/^www\./, '');
	const parts = target.pathname.split('/').filter(Boolean);

	// GitHub repositories, issues, PRs, discussions
	if (host === 'github.com' && parts.length >= 2) {
		const [owner, repo] = parts;
		if (
			owner &&
			repo &&
			!['orgs', 'topics', 'settings', 'marketplace', 'explore', 'sponsors', 'features'].includes(
				owner.toLowerCase()
			)
		) {
			return `https://opengraph.githubassets.com/1/${encodeURIComponent(owner)}/${encodeURIComponent(repo.replace(/\.git$/i, ''))}`;
		}
	}

	// YouTube watch / short / youtu.be links
	if (host === 'youtu.be' && parts[0] && /^[A-Za-z0-9_-]{8,15}$/.test(parts[0])) {
		return `https://i.ytimg.com/vi/${parts[0]}/hqdefault.jpg`;
	}
	if (host === 'youtube.com' || host === 'm.youtube.com') {
		const v = target.searchParams.get('v');
		if (v && /^[A-Za-z0-9_-]{8,15}$/.test(v)) {
			return `https://i.ytimg.com/vi/${v}/hqdefault.jpg`;
		}
		if ((parts[0] === 'shorts' || parts[0] === 'embed') && parts[1] && /^[A-Za-z0-9_-]{8,15}$/.test(parts[1])) {
			return `https://i.ytimg.com/vi/${parts[1]}/hqdefault.jpg`;
		}
	}

	return null;
}

export function extractHeadMeta(
	html: string,
	baseUrl: string
): {
	title: string | null;
	description: string | null;
	image: string | null;
	siteName: string | null;
} {
	const headEnd = html.search(/<\/head>/i);
	const slice = headEnd > 0 ? html.slice(0, headEnd) : html;

	const metaMap = new Map<string, string>();
	const metaTagRe = /<meta\b([^>]{1,1800})>/gi;
	const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

	let tagMatch: RegExpExecArray | null;
	while ((tagMatch = metaTagRe.exec(slice)) !== null) {
		const attrsRaw = tagMatch[1];
		let key = '';
		let content = '';
		let attrMatch: RegExpExecArray | null;
		attrRe.lastIndex = 0;
		while ((attrMatch = attrRe.exec(attrsRaw)) !== null) {
			const attrName = attrMatch[1].toLowerCase();
			const attrVal = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
			if (attrName === 'property' || attrName === 'name' || attrName === 'itemprop') {
				if (!key) key = attrVal.toLowerCase().trim();
			} else if (attrName === 'content') {
				content = attrVal;
			}
		}
		if (key && content && !metaMap.has(key)) {
			metaMap.set(key, content);
		}
	}

	const titleTagMatch = slice.match(/<title[^>]*>([\s\S]{1,350}?)<\/title>/i);

	const rawTitle =
		metaMap.get('og:title') ||
		metaMap.get('twitter:title') ||
		(titleTagMatch?.[1] ? titleTagMatch[1] : '');
	const rawDesc =
		metaMap.get('og:description') ||
		metaMap.get('twitter:description') ||
		metaMap.get('description') ||
		'';
	const rawSiteName = metaMap.get('og:site_name') || metaMap.get('application-name') || '';
	const rawImage =
		metaMap.get('og:image:secure_url') ||
		metaMap.get('og:image') ||
		metaMap.get('og:image:url') ||
		metaMap.get('twitter:image') ||
		metaMap.get('twitter:image:src') ||
		metaMap.get('image') ||
		null;

	const title = rawTitle ? decodeHtmlEntities(rawTitle).slice(0, 180) : null;
	const description = rawDesc ? decodeHtmlEntities(rawDesc).slice(0, 260) : null;
	const siteName = rawSiteName ? decodeHtmlEntities(rawSiteName).slice(0, 80) : null;
	const image = sanitizeSocialImageUrl(rawImage, baseUrl);

	return { title, description, image, siteName };
}

// Follow redirects manually so a public host cannot 302-redirect into RFC1918 or cloud metadata IPs
async function fetchWithSafeRedirects(initial: URL): Promise<{ res: Response; finalUrl: URL }> {
	let current = initial;
	for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
		const res = await fetch(current.toString(), {
			method: 'GET',
			redirect: 'manual',
			signal: AbortSignal.timeout(4500),
			headers: {
				'User-Agent':
					'Mozilla/5.0 (compatible; PAQI-HelpUs-LinkPreview/1.0; +https://pakairquality.com)',
				Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5',
				'Accept-Language': 'en-US,en;q=0.9'
			}
		});

		if (
			(res.status === 301 ||
				res.status === 302 ||
				res.status === 303 ||
				res.status === 307 ||
				res.status === 308) &&
			res.headers.get('location')
		) {
			res.body?.cancel().catch(() => {});
			if (hop === MAX_REDIRECTS) {
				throw new Error('Too many redirects');
			}
			const nextUrl = new URL(res.headers.get('location')!, current);
			const safetyErr = await assertPublicDestination(nextUrl);
			if (safetyErr) {
				throw new Error(safetyErr);
			}
			current = nextUrl;
			continue;
		}

		return { res, finalUrl: current };
	}

	throw new Error('Too many redirects');
}

function cacheResult(key: string, value: CheckedUrl): CheckedUrl {
	if (inspectCache.size >= MAX_CACHE_ENTRIES) {
		const oldestKey = inspectCache.keys().next().value;
		if (oldestKey) inspectCache.delete(oldestKey);
	}
	inspectCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
	return value;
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
			hostname: '',
			siteName: null,
			reachable: false,
			status: null,
			botProtected: false,
			isBareHomepage: false,
			title: null,
			description: null,
			image: null,
			error: 'Invalid URL syntax (include https://)'
		};
	}

	const cleanHost = parsed.hostname.toLowerCase().replace(/^www\./, '');
	const pathDepth = parsed.pathname.replace(/\/+$/, '');
	const isBareHomepage =
		pathDepth === '' && parsed.search === '' && GENERIC_ROOT_DOMAINS.has(cleanHost);

	const cacheKey = parsed.toString();
	const cached = inspectCache.get(cacheKey);
	if (cached && Date.now() < cached.expiresAt) {
		return { ...cached.value, url: trimmed };
	}

	const safetyErr = await assertPublicDestination(parsed);
	if (safetyErr) {
		return {
			url: trimmed,
			normalizedUrl: parsed.toString(),
			hostname: cleanHost,
			siteName: null,
			reachable: false,
			status: null,
			botProtected: false,
			isBareHomepage,
			title: null,
			description: null,
			image: null,
			error: safetyErr
		};
	}

	// Special convenience: if someone pastes an arxiv.org/pdf/<id> link directly, inspect /abs/<id> for rich metadata
	let inspectTarget = parsed;
	const arxivPdfMatch =
		cleanHost === 'arxiv.org' ? parsed.pathname.match(/^\/pdf\/([0-9]{4}\.[0-9]{4,5}(?:v\d+)?)(?:\.pdf)?$/i) : null;
	if (arxivPdfMatch?.[1]) {
		inspectTarget = new URL(`https://arxiv.org/abs/${arxivPdfMatch[1]}`);
	}

	try {
		const { res, finalUrl } = await fetchWithSafeRedirects(inspectTarget);
		const finalHost = finalUrl.hostname.toLowerCase().replace(/^www\./, '');
		const deterministicImage = fallbackSocialImageForUrl(finalUrl);

		// Substack, Cloudflare, X, and academic publishers frequently return 401/403/429 to server fetches.
		if (res.status === 401 || res.status === 403 || res.status === 429) {
			res.body?.cancel().catch(() => {});
			return cacheResult(cacheKey, {
				url: trimmed,
				normalizedUrl: finalUrl.toString(),
				hostname: finalHost,
				siteName: finalHost,
				reachable: true,
				status: res.status,
				botProtected: true,
				isBareHomepage,
				title: null,
				description: null,
				image: deterministicImage,
				error: null
			});
		}

		if (res.status === 404 || res.status === 410 || res.status >= 500) {
			res.body?.cancel().catch(() => {});
			return {
				url: trimmed,
				normalizedUrl: finalUrl.toString(),
				hostname: finalHost,
				siteName: finalHost,
				reachable: false,
				status: res.status,
				botProtected: false,
				isBareHomepage,
				title: null,
				description: null,
				image: null,
				error: `HTTP ${res.status}`
			};
		}

		const contentType = res.headers.get('content-type') || '';
		if (!contentType.includes('html') && !contentType.includes('xml')) {
			res.body?.cancel().catch(() => {});
			const fileLabel = finalUrl.pathname.split('/').filter(Boolean).pop() || contentType.split(';')[0] || finalHost;
			return cacheResult(cacheKey, {
				url: trimmed,
				normalizedUrl: arxivPdfMatch ? parsed.toString() : finalUrl.toString(),
				hostname: finalHost,
				siteName: finalHost,
				reachable: true,
				status: res.status,
				botProtected: false,
				isBareHomepage,
				title: decodeURIComponent(fileLabel).slice(0, 140),
				description: contentType.split(';')[0] || null,
				image: deterministicImage,
				error: null
			});
		}

		// Stream up to 128 KB and stop early once </head> appears
		const reader = res.body?.getReader();
		const chunks: Uint8Array[] = [];
		let total = 0;
		if (reader) {
			while (total < MAX_HEAD_BYTES) {
				const { done, value } = await reader.read();
				if (done || !value) break;
				chunks.push(value);
				total += value.byteLength;
				const tail = Buffer.from(value).toString('utf8');
				if (/<\/head>/i.test(tail)) break;
			}
			reader.cancel().catch(() => {});
		}

		const headHtml = Buffer.concat(chunks).toString('utf8');
		const meta = extractHeadMeta(headHtml, finalUrl.toString());

		return cacheResult(cacheKey, {
			url: trimmed,
			normalizedUrl: arxivPdfMatch ? parsed.toString() : finalUrl.toString(),
			hostname: finalHost,
			siteName: meta.siteName || finalHost,
			reachable: true,
			status: res.status,
			botProtected: false,
			isBareHomepage,
			title: meta.title,
			description: meta.description,
			image: meta.image || deterministicImage,
			error: null
		});
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Connection failed';
		return {
			url: trimmed,
			normalizedUrl: parsed.toString(),
			hostname: cleanHost,
			siteName: null,
			reachable: false,
			status: null,
			botProtected: false,
			isBareHomepage,
			title: null,
			description: null,
			image: null,
			error: msg.includes('aborted') || msg.includes('timeout') ? 'Timed out after 4.5s' : msg
		};
	}
}
