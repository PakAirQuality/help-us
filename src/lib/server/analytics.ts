import { createHash } from 'node:crypto';
import { getConfig, getPlatformEnv } from './config';
import { ensureDbSchema } from './db';
import { getSqlAdapter, type SqlAdapter } from './sql';

export type VisitKind = 'page' | 'markdown' | 'bot';
export type DeviceClass = 'desktop' | 'mobile' | 'cli/bot';

export interface DailyTrafficPoint {
	day: string;
	uniques: number;
	views: number;
	markdownViews: number;
}

export interface BreakdownItem {
	label: string;
	uniques: number;
	views: number;
}

export interface GeoBreakdownItem {
	country: string;
	city: string | null;
	uniques: number;
	views: number;
}

export interface AnalyticsSnapshot {
	totals: {
		allTimeUniques: number;
		allTimeViews: number;
		last7dUniques: number;
		last7dViews: number;
		todayUniques: number;
		todayViews: number;
		markdownAndAgentReads: number;
	};
	funnel: {
		uniqueVisitors: number;
		step1Attempted: number;
		step1Passed: number;
		step2Saved: number;
		completedWithCv: number;
	};
	daily14d: DailyTrafficPoint[];
	topSources: BreakdownItem[];
	topLocations: GeoBreakdownItem[];
	devices: BreakdownItem[];
}

let schemaReadyKey: string | null = null;
let schemaInitInFlight: Promise<void> | null = null;

// Short 60s cooldown so rapid reloads / HMR / double-fetches from the same visitor don't inflate view counts
const recentVisitCooldown = new Map<string, number>();

const BOT_UA_RE =
	/\b(bot|crawler|spider|slurp|googlebot|bingbot|applebot|yandexbot|duckduckbot|baiduspider|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|amazonbot|bingpreview|facebookexternalhit|meta-externalagent|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|claudebot|claude-web|gptbot|chatgpt-user|oai-searchbot|perplexitybot|bytespider|ccbot|curl|wget|httpie|python-requests|python-httpx|go-http-client|headlesschrome|lighthouse)\b/i;

const MOBILE_UA_RE = /\b(iphone|ipad|ipod|android|mobile|blackberry|iemobile|opera mini)\b/i;

const REFERRER_ALIASES: Record<string, string> = {
	't.co': 'x.com',
	'twitter.com': 'x.com',
	'mobile.twitter.com': 'x.com',
	'lnkd.in': 'linkedin.com',
	'l.facebook.com': 'facebook.com',
	'lm.facebook.com': 'facebook.com',
	'l.instagram.com': 'instagram.com',
	'youtu.be': 'youtube.com',
	'm.youtube.com': 'youtube.com'
};

async function ensureAnalyticsSchema(): Promise<SqlAdapter> {
	const db = await ensureDbSchema();
	const key = getPlatformEnv()?.DB ? 'd1' : getConfig().dataDir;
	if (schemaReadyKey === key) return db;

	if (!schemaInitInFlight) {
		schemaInitInFlight = (async () => {
			await db.execStatements([
				`CREATE TABLE IF NOT EXISTS visits (
					id INTEGER PRIMARY KEY AUTOINCREMENT,
					day TEXT NOT NULL,
					ts TEXT NOT NULL,
					visitor_hash TEXT NOT NULL,
					kind TEXT NOT NULL,
					source TEXT NOT NULL,
					country TEXT,
					city TEXT,
					device TEXT NOT NULL
				)`,
				`CREATE INDEX IF NOT EXISTS idx_visits_day_kind ON visits(day DESC, kind)`,
				`CREATE INDEX IF NOT EXISTS idx_visits_kind_day ON visits(kind, day DESC)`,
				`CREATE INDEX IF NOT EXISTS idx_visits_source ON visits(kind, source)`,
				`CREATE INDEX IF NOT EXISTS idx_visits_country ON visits(kind, country)`
			]);
			schemaReadyKey = key;
		})().finally(() => {
			schemaInitInFlight = null;
		});
	}

	await schemaInitInFlight;
	return db;
}

/**
 * Daily-rotating salted hash of (day + IP + User-Agent).
 * Raw IP addresses are never stored on disk.
 */
export function computeDailyVisitorHash(
	ip: string,
	userAgent: string,
	dayUtc: string,
	secret = getConfig().sessionSecret
): string {
	return createHash('sha256')
		.update(`${secret}:visit:${dayUtc}:${ip}:${userAgent.slice(0, 160)}`)
		.digest('hex')
		.slice(0, 16);
}

export function classifyDevice(userAgent: string, kind: VisitKind): DeviceClass {
	if (kind !== 'page' || BOT_UA_RE.test(userAgent)) return 'cli/bot';
	if (MOBILE_UA_RE.test(userAgent)) return 'mobile';
	return 'desktop';
}

export function extractTrafficSource(url: URL, refererHeader: string | null): string {
	const rawTag =
		url.searchParams.get('ref') ||
		url.searchParams.get('utm_source') ||
		url.searchParams.get('source');
	if (rawTag) {
		const cleaned = rawTag
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9._-]/g, '')
			.slice(0, 40);
		if (cleaned) return `ref:${cleaned}`;
	}

	if (!refererHeader) return 'direct';
	try {
		const refUrl = new URL(refererHeader);
		const refHost = refUrl.hostname.toLowerCase().replace(/^www\./, '');
		const selfHost = url.hostname.toLowerCase().replace(/^www\./, '');
		if (!refHost || refHost === selfHost || refHost === 'localhost' || refHost === '127.0.0.1') {
			return 'direct';
		}
		return (REFERRER_ALIASES[refHost] || refHost).slice(0, 60);
	} catch {
		return 'direct';
	}
}

export function extractGeoFromHeaders(headers: Headers): {
	country: string | null;
	city: string | null;
} {
	const rawCountry =
		headers.get('cf-ipcountry') ||
		headers.get('x-appengine-country') ||
		headers.get('x-vercel-ip-country') ||
		headers.get('fly-client-country') ||
		headers.get('x-country-code');

	let country: string | null = null;
	if (rawCountry) {
		const code = rawCountry.trim().toUpperCase();
		if (/^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'ZZ' && code !== 'T1') {
			country = code;
		}
	}

	const rawCity =
		headers.get('cf-ipcity') ||
		headers.get('x-appengine-city') ||
		headers.get('x-vercel-ip-city');

	let city: string | null = null;
	if (rawCity) {
		try {
			const decoded = decodeURIComponent(rawCity).trim();
			if (decoded && decoded.toLowerCase() !== 'unknown' && decoded !== '?') {
				city = decoded.replace(/[^\p{L}\p{N}\s.'-]/gu, '').slice(0, 48) || null;
			}
		} catch {
			city = rawCity.trim().slice(0, 48) || null;
		}
	}

	return { country, city };
}

export async function recordVisit(params: {
	url: URL;
	headers: Headers;
	ip: string;
	forceKind?: 'markdown';
	bypassCooldown?: boolean;
}): Promise<void> {
	try {
		const ua = params.headers.get('user-agent') || '';
		const now = new Date();
		const iso = now.toISOString();
		const day = iso.slice(0, 10);

		let kind: VisitKind;
		if (params.forceKind === 'markdown') {
			kind = 'markdown';
		} else if (BOT_UA_RE.test(ua)) {
			kind = 'bot';
		} else {
			kind = 'page';
		}

		const visitorHash = computeDailyVisitorHash(params.ip, ua, day);
		const cooldownKey = `${visitorHash}:${kind}`;
		const nowMs = now.getTime();

		if (!params.bypassCooldown) {
			const lastSeen = recentVisitCooldown.get(cooldownKey);
			if (lastSeen && nowMs - lastSeen < 60_000) {
				return;
			}
			recentVisitCooldown.set(cooldownKey, nowMs);
			if (recentVisitCooldown.size > 2500) {
				for (const [k, ts] of recentVisitCooldown) {
					if (nowMs - ts >= 60_000) recentVisitCooldown.delete(k);
				}
			}
		}

		const db = await ensureAnalyticsSchema();
		const source = extractTrafficSource(params.url, params.headers.get('referer'));
		const { country, city } = extractGeoFromHeaders(params.headers);
		const device = classifyDevice(ua, kind);

		await db.run(
			`INSERT INTO visits (day, ts, visitor_hash, kind, source, country, city, device)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			day,
			iso,
			visitorHash,
			kind,
			source,
			country,
			city,
			device
		);
	} catch (err) {
		console.error('[help-us] analytics recordVisit error:', err);
	}
}

function buildPastDaysUtc(numDays: number): string[] {
	const days: string[] = [];
	const base = new Date();
	base.setUTCHours(0, 0, 0, 0);
	for (let i = numDays - 1; i >= 0; i--) {
		const d = new Date(base.getTime() - i * 86_400_000);
		days.push(d.toISOString().slice(0, 10));
	}
	return days;
}

export async function getAnalyticsSnapshot(): Promise<AnalyticsSnapshot> {
	const db = await ensureAnalyticsSchema();
	const days14 = buildPastDaysUtc(14);
	const today = days14[days14.length - 1];
	const day7Cutoff = days14[days14.length - 7];
	const day14Cutoff = days14[0];

	const [totalsRow, rawDaily, topSources, topLocations, devices, funnelRow] = await Promise.all([
		db.first<{
			all_uniques: number;
			all_views: number;
			d7_uniques: number;
			d7_views: number;
			today_uniques: number;
			today_views: number;
			md_reads: number;
		}>(
			`SELECT
				COUNT(DISTINCT CASE WHEN kind = 'page' THEN visitor_hash END) AS all_uniques,
				SUM(CASE WHEN kind = 'page' THEN 1 ELSE 0 END) AS all_views,
				COUNT(DISTINCT CASE WHEN kind = 'page' AND day >= ? THEN visitor_hash END) AS d7_uniques,
				SUM(CASE WHEN kind = 'page' AND day >= ? THEN 1 ELSE 0 END) AS d7_views,
				COUNT(DISTINCT CASE WHEN kind = 'page' AND day = ? THEN visitor_hash END) AS today_uniques,
				SUM(CASE WHEN kind = 'page' AND day = ? THEN 1 ELSE 0 END) AS today_views,
				SUM(CASE WHEN kind = 'markdown' THEN 1 ELSE 0 END) AS md_reads
			 FROM visits`,
			day7Cutoff,
			day7Cutoff,
			today,
			today
		),
		db.all<{
			day: string;
			uniques: number;
			views: number;
			md_views: number;
		}>(
			`SELECT
				day,
				COUNT(DISTINCT CASE WHEN kind = 'page' THEN visitor_hash END) AS uniques,
				SUM(CASE WHEN kind = 'page' THEN 1 ELSE 0 END) AS views,
				SUM(CASE WHEN kind = 'markdown' THEN 1 ELSE 0 END) AS md_views
			 FROM visits
			 WHERE day >= ?
			 GROUP BY day`,
			day14Cutoff
		),
		db.all<BreakdownItem>(
			`SELECT source AS label, COUNT(DISTINCT visitor_hash) AS uniques, COUNT(*) AS views
			 FROM visits
			 WHERE kind = 'page'
			 GROUP BY source
			 ORDER BY uniques DESC, views DESC
			 LIMIT 10`
		),
		db.all<GeoBreakdownItem>(
			`SELECT
				COALESCE(country, 'UNPROXIED') AS country,
				city,
				COUNT(DISTINCT visitor_hash) AS uniques,
				COUNT(*) AS views
			 FROM visits
			 WHERE kind = 'page'
			 GROUP BY COALESCE(country, 'UNPROXIED'), city
			 ORDER BY uniques DESC, views DESC
			 LIMIT 10`
		),
		db.all<BreakdownItem>(
			`SELECT
				CASE WHEN kind = 'markdown' THEN 'markdown (.md)' ELSE device END AS label,
				COUNT(DISTINCT visitor_hash) AS uniques,
				COUNT(*) AS views
			 FROM visits
			 WHERE kind IN ('page', 'markdown')
			 GROUP BY CASE WHEN kind = 'markdown' THEN 'markdown (.md)' ELSE device END
			 ORDER BY views DESC`
		),
		db.first<{
			step1_attempted: number;
			step1_passed: number;
			step2_saved: number;
			completed_cv: number;
		}>(
			`SELECT
				COUNT(*) AS step1_attempted,
				SUM(CASE WHEN status NOT IN ('DRAFT', 'STEP1_FAILED') THEN 1 ELSE 0 END) AS step1_passed,
				SUM(CASE WHEN step2_at IS NOT NULL OR status IN ('STEP2_PASSED', 'PENDING_HUMAN', 'APPROVED_STEP3', 'COMPLETED') THEN 1 ELSE 0 END) AS step2_saved,
				SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_cv
			 FROM candidates`
		)
	]);

	const dailyMap = new Map(rawDaily.map((r) => [r.day, r]));
	const daily14d: DailyTrafficPoint[] = days14.map((d) => {
		const hit = dailyMap.get(d);
		return {
			day: d,
			uniques: Number(hit?.uniques || 0),
			views: Number(hit?.views || 0),
			markdownViews: Number(hit?.md_views || 0)
		};
	});

	return {
		totals: {
			allTimeUniques: Number(totalsRow?.all_uniques || 0),
			allTimeViews: Number(totalsRow?.all_views || 0),
			last7dUniques: Number(totalsRow?.d7_uniques || 0),
			last7dViews: Number(totalsRow?.d7_views || 0),
			todayUniques: Number(totalsRow?.today_uniques || 0),
			todayViews: Number(totalsRow?.today_views || 0),
			markdownAndAgentReads: Number(totalsRow?.md_reads || 0)
		},
		funnel: {
			uniqueVisitors: Number(totalsRow?.all_uniques || 0),
			step1Attempted: Number(funnelRow?.step1_attempted || 0),
			step1Passed: Number(funnelRow?.step1_passed || 0),
			step2Saved: Number(funnelRow?.step2_saved || 0),
			completedWithCv: Number(funnelRow?.completed_cv || 0)
		},
		daily14d,
		topSources,
		topLocations,
		devices
	};
}
