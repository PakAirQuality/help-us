import { normalizeUserUrl } from '$lib/url';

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

const ALLOWED_PORTS = new Set(['', '80', '443']);
const MAX_REDIRECTS = 4;
const MAX_HEAD_BYTES = 131_072; // 128 KB max bytes, stops early at </head>
const REQUEST_TIMEOUT_MS = 6000;
const BOT_BLOCKED_STATUSES = new Set([401, 403, 405, 406, 429, 451, 503, 999]);

function isBotBlockedStatus(status: number): boolean {
	return BOT_BLOCKED_STATUSES.has(status) || (status >= 520 && status <= 530);
}
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;

const inspectCache = new Map<string, { expiresAt: number; value: CheckedUrl }>();

const IPV4_RE =
	/^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export function stripIpv6Brackets(host: string): string {
	const trimmed = host.trim();
	const unbracketed =
		trimmed.startsWith('[') && trimmed.endsWith(']') ? trimmed.slice(1, -1) : trimmed;
	const zoneIdx = unbracketed.indexOf('%');
	return zoneIdx !== -1 ? unbracketed.slice(0, zoneIdx) : unbracketed;
}

/**
 * Pure TypeScript IPv4 / IPv6 validator (zero node:net dependency for edge runtimes).
 */
export function detectIpVersion(rawIp: string): 0 | 4 | 6 {
	const ip = stripIpv6Brackets(rawIp);
	if (!ip) return 0;
	if (IPV4_RE.test(ip)) return 4;
	if (!ip.includes(':')) return 0;

	const dblSplit = ip.split('::');
	if (dblSplit.length > 2) return 0;

	const parseSide = (part: string, allowTrailingIpv4: boolean): number | null => {
		if (!part) return 0;
		const groups = part.split(':');
		let count = 0;
		for (let i = 0; i < groups.length; i++) {
			const g = groups[i];
			if (allowTrailingIpv4 && i === groups.length - 1 && IPV4_RE.test(g)) {
				count += 2;
				continue;
			}
			if (!/^[0-9a-f]{1,4}$/i.test(g)) return null;
			count += 1;
		}
		return count;
	};

	if (dblSplit.length === 2) {
		const left = parseSide(dblSplit[0], false);
		const right = parseSide(dblSplit[1], true);
		if (left === null || right === null) return 0;
		return left + right <= 7 ? 6 : 0;
	}

	const total = parseSide(ip, true);
	return total === 8 ? 6 : 0;
}

function hexPairToIpv4(hiHex: string, loHex: string): string | null {
	if (!/^[0-9a-f]{1,4}$/i.test(hiHex) || !/^[0-9a-f]{1,4}$/i.test(loHex)) return null;
	const hi = Number.parseInt(hiHex, 16);
	const lo = Number.parseInt(loHex, 16);
	return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

function extractEmbeddedIpv4FromIpv6(lowerIpv6: string): string | null {
	const dottedMatch = lowerIpv6.match(/^(?:::ffff:|::ffff:0:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
	if (dottedMatch?.[1]) return dottedMatch[1];

	const hexMapped = lowerIpv6.match(
		/^(?:::ffff:|::ffff:0:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/
	);
	if (hexMapped) return hexPairToIpv4(hexMapped[1], hexMapped[2]);

	const sixToFour = lowerIpv6.match(/^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4})(?::|$)/);
	if (sixToFour) return hexPairToIpv4(sixToFour[1], sixToFour[2]);

	return null;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
	const ip = stripIpv6Brackets(rawIp);
	const version = detectIpVersion(ip);
	if (version === 4) {
		const parts = ip.split('.').map(Number);
		const [a, b, c] = parts;
		if (a === 0 || a === 10 || a === 127) return true;
		if (a === 169 && b === 254) return true; // Cloud metadata & link-local
		if (a === 172 && b >= 16 && b <= 31) return true;
		if (a === 192 && b === 168) return true;
		if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
		if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
		if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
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
		if (lower.startsWith('ff')) return true; // Multicast
		if (lower.startsWith('2001:db8:') || lower === '2001:db8::') return true; // Documentation
		if (lower.startsWith('100::')) return true; // Discard-only

		const embeddedV4 = extractEmbeddedIpv4FromIpv6(lower);
		if (embeddedV4) {
			return isPrivateOrReservedIp(embeddedV4);
		}
		return false;
	}
	return true;
}

function safeDecodeUri(raw: string): string {
	try {
		return decodeURIComponent(raw);
	} catch {
		return raw;
	}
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

export function isDisallowedHostname(rawHost: string): boolean {
	const lower = stripIpv6Brackets(rawHost).toLowerCase();
	if (
		!lower ||
		lower === 'localhost' ||
		lower.endsWith('.local') ||
		lower.endsWith('.internal') ||
		lower.endsWith('.localhost') ||
		lower.endsWith('.home.arpa')
	) {
		return true;
	}
	if (detectIpVersion(lower) !== 0) {
		return isPrivateOrReservedIp(lower);
	}
	// Reject bare single-label hostnames (e.g. http://redis/ or decimal-encoded IPv4 integers)
	if (!lower.includes('.')) {
		return true;
	}
	return false;
}

function assertPublicDestination(target: URL): string | null {
	if (target.protocol !== 'https:' && target.protocol !== 'http:') {
		return 'Only http(s) URLs are accepted';
	}
	if (target.username || target.password) {
		return 'Credentials in URLs are not allowed';
	}
	if (!ALLOWED_PORTS.has(target.port)) {
		return 'Non-standard ports are not allowed';
	}
	if (isDisallowedHostname(target.hostname)) {
		return 'Private or loopback hosts are not allowed';
	}
	return null;
}

export function sanitizeSocialImageUrl(
	rawImage: string | null | undefined,
	baseUrl: string
): string | null {
	if (!rawImage || typeof rawImage !== 'string') return null;
	const cleaned = decodeHtmlEntities(rawImage);
	if (!cleaned || cleaned.length > 1200) return null;
	try {
		const resolved = new URL(cleaned, baseUrl);
		if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return null;
		if (resolved.username || resolved.password) return null;
		if (!ALLOWED_PORTS.has(resolved.port)) return null;
		if (isDisallowedHostname(resolved.hostname)) return null;
		return resolved.toString();
	} catch {
		return null;
	}
}

function fallbackSocialImageForUrl(target: URL): string | null {
	const host = stripIpv6Brackets(target.hostname).toLowerCase().replace(/^www\./, '');
	const parts = target.pathname.split('/').filter(Boolean);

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

	if (host === 'youtu.be' && parts[0] && /^[A-Za-z0-9_-]{8,15}$/.test(parts[0])) {
		return `https://i.ytimg.com/vi/${parts[0]}/hqdefault.jpg`;
	}
	if (host === 'youtube.com' || host === 'm.youtube.com') {
		const v = target.searchParams.get('v');
		if (v && /^[A-Za-z0-9_-]{8,15}$/.test(v)) {
			return `https://i.ytimg.com/vi/${v}/hqdefault.jpg`;
		}
		if (
			(parts[0] === 'shorts' || parts[0] === 'embed') &&
			parts[1] &&
			/^[A-Za-z0-9_-]{8,15}$/.test(parts[1])
		) {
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

interface HeadFetchResult {
	status: number;
	contentType: string;
	headHtml: string;
	finalUrl: URL;
}

async function fetchWithSafeRedirects(initial: URL): Promise<HeadFetchResult> {
	let current = initial;
	for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
		const safetyErr = assertPublicDestination(current);
		if (safetyErr) {
			throw new Error(safetyErr);
		}

		const res = await fetch(current.toString(), {
			method: 'GET',
			redirect: 'manual',
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
			headers: {
				'User-Agent':
					'Mozilla/5.0 (compatible; PAQI-HelpUs-LinkPreview/1.0; +https://pakairquality.com)',
				Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5',
				'Accept-Language': 'en-US,en;q=0.9'
			}
		});

		const locationHeader = res.headers.get('location');
		if (
			(res.status === 301 ||
				res.status === 302 ||
				res.status === 303 ||
				res.status === 307 ||
				res.status === 308) &&
			locationHeader
		) {
			res.body?.cancel().catch(() => {});
			if (hop === MAX_REDIRECTS) {
				throw new Error('Too many redirects');
			}
			current = new URL(locationHeader, current);
			continue;
		}

		const contentType = res.headers.get('content-type') || '';
		const lowerType = contentType.toLowerCase();
		if (res.status >= 400 || (!lowerType.includes('html') && !lowerType.includes('xml'))) {
			res.body?.cancel().catch(() => {});
			return { status: res.status, contentType, headHtml: '', finalUrl: current };
		}

		const reader = res.body?.getReader();
		const chunks: Uint8Array[] = [];
		const decoder = new TextDecoder();
		let total = 0;
		if (reader) {
			while (total < MAX_HEAD_BYTES) {
				const { done, value } = await reader.read();
				if (done || !value) break;
				const remaining = MAX_HEAD_BYTES - total;
				const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
				chunks.push(slice);
				total += slice.byteLength;
				const textTail = decoder.decode(slice, { stream: true });
				if (/<\/head>/i.test(textTail)) break;
			}
			reader.cancel().catch(() => {});
		}

		const combined = new Uint8Array(total);
		let offset = 0;
		for (const chunk of chunks) {
			combined.set(chunk, offset);
			offset += chunk.byteLength;
		}
		const headHtml = new TextDecoder().decode(combined);
		return { status: res.status, contentType, headHtml, finalUrl: current };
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
	const normalizedInput = normalizeUserUrl(trimmed, 500);
	if (!normalizedInput) {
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
			error: 'Invalid URL syntax (enter a valid domain or https://...)'
		};
	}

	let parsed: URL;
	try {
		parsed = new URL(normalizedInput);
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

	const cleanHost = stripIpv6Brackets(parsed.hostname).toLowerCase().replace(/^www\./, '');
	const pathDepth = parsed.pathname.replace(/\/+$/, '');
	const isBareHomepage =
		pathDepth === '' && parsed.search === '' && GENERIC_ROOT_DOMAINS.has(cleanHost);

	const cacheKey = parsed.toString();
	const cached = inspectCache.get(cacheKey);
	if (cached && Date.now() < cached.expiresAt) {
		return { ...cached.value, url: trimmed };
	}

	const safetyErr = assertPublicDestination(parsed);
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

	let inspectTarget = parsed;
	const arxivPdfMatch =
		cleanHost === 'arxiv.org'
			? parsed.pathname.match(/^\/pdf\/([0-9]{4}\.[0-9]{4,5}(?:v\d+)?)(?:\.pdf)?$/i)
			: null;
	if (arxivPdfMatch?.[1]) {
		inspectTarget = new URL(`https://arxiv.org/abs/${arxivPdfMatch[1]}`);
	}

	try {
		const { status, contentType, headHtml, finalUrl } = await fetchWithSafeRedirects(inspectTarget);
		const finalHost = stripIpv6Brackets(finalUrl.hostname).toLowerCase().replace(/^www\./, '');
		const deterministicImage = fallbackSocialImageForUrl(finalUrl);

		if (isBotBlockedStatus(status)) {
			return cacheResult(cacheKey, {
				url: trimmed,
				normalizedUrl: finalUrl.toString(),
				hostname: finalHost,
				siteName: finalHost,
				reachable: true,
				status,
				botProtected: true,
				isBareHomepage,
				title: null,
				description: null,
				image: deterministicImage,
				error: null
			});
		}

		if (status === 404 || status === 410 || status >= 500) {
			return {
				url: trimmed,
				normalizedUrl: finalUrl.toString(),
				hostname: finalHost,
				siteName: finalHost,
				reachable: false,
				status,
				botProtected: false,
				isBareHomepage,
				title: null,
				description: null,
				image: null,
				error: `HTTP ${status}`
			};
		}

		if (!contentType.toLowerCase().includes('html') && !contentType.toLowerCase().includes('xml')) {
			const fileLabel =
				finalUrl.pathname.split('/').filter(Boolean).pop() ||
				contentType.split(';')[0] ||
				finalHost;
			return cacheResult(cacheKey, {
				url: trimmed,
				normalizedUrl: arxivPdfMatch ? parsed.toString() : finalUrl.toString(),
				hostname: finalHost,
				siteName: finalHost,
				reachable: true,
				status,
				botProtected: false,
				isBareHomepage,
				title: safeDecodeUri(fileLabel).slice(0, 140),
				description: contentType.split(';')[0] || null,
				image: deterministicImage,
				error: null
			});
		}

		const meta = extractHeadMeta(headHtml, finalUrl.toString());

		return cacheResult(cacheKey, {
			url: trimmed,
			normalizedUrl: arxivPdfMatch ? parsed.toString() : finalUrl.toString(),
			hostname: finalHost,
			siteName: meta.siteName || finalHost,
			reachable: true,
			status,
			botProtected: false,
			isBareHomepage,
			title: meta.title,
			description: meta.description,
			image: meta.image || deterministicImage,
			error: null
		});
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Connection failed';
		const blockedBySafety =
			msg.includes('not allowed') || msg.includes('Only http(s)') || msg.includes('Credentials');
		if (!blockedBySafety) {
			return cacheResult(cacheKey, {
				url: trimmed,
				normalizedUrl: parsed.toString(),
				hostname: cleanHost,
				siteName: cleanHost,
				reachable: true,
				status: null,
				botProtected: true,
				isBareHomepage,
				title: null,
				description: null,
				image: fallbackSocialImageForUrl(parsed),
				error: null
			});
		}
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
			error: msg
		};
	}
}
