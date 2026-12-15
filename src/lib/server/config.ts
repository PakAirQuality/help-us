import { randomBytes } from 'node:crypto';
import { getRequestEvent } from '$app/server';
import type { CfPlatformEnv } from './cf-types';

let ephemeralFallbackSecret: string | null = null;
function getEphemeralFallbackSecret(): string {
	if (!ephemeralFallbackSecret) {
		ephemeralFallbackSecret = randomBytes(32).toString('hex');
	}
	return ephemeralFallbackSecret;
}
let warnedEphemeralSecret = false;

const KNOWN_PLACEHOLDER_TOKENS = new Set([
	'',
	'dev-admin-token-change-me',
	'change-me-to-a-long-random-secret',
	'change-me-to-another-long-random-secret',
	'changeme',
	'admin',
	'password'
]);

export function isWeakOrDefaultSecret(val: string | undefined | null): boolean {
	const trimmed = (val || '').trim();
	if (trimmed.length < 16) return true;
	return KNOWN_PLACEHOLDER_TOKENS.has(trimmed.toLowerCase());
}

export function getPlatformEnv(): CfPlatformEnv | undefined {
	try {
		return getRequestEvent()?.platform?.env;
	} catch {
		return undefined;
	}
}

function readEnvStr(key: string): string {
	const plat = getPlatformEnv();
	const fromPlat = plat?.[key];
	if (typeof fromPlat === 'string') return fromPlat.trim();
	if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
		return process.env[key]!.trim();
	}
	return '';
}

function hasEnvKey(key: string): boolean {
	const plat = getPlatformEnv();
	if (plat && typeof plat[key] === 'string') return true;
	return typeof process !== 'undefined' && Boolean(process.env && key in process.env);
}

function parseCsvList(raw: string): string[] {
	return raw
		.split(',')
		.map((s) => s.trim().toLowerCase())
		.filter(Boolean);
}

export function getConfig() {
	const nodeEnv = readEnvStr('NODE_ENV');
	const publicUrlRaw = readEnvStr('PUBLIC_SITE_URL') || 'http://localhost:5173';
	const isProd = nodeEnv === 'production' || publicUrlRaw.startsWith('https://');

	const rawAdminToken = readEnvStr('ADMIN_TOKEN');
	const adminToken = rawAdminToken || (isProd ? '' : 'dev-admin-token-change-me');

	const rawSessionSecret = readEnvStr('SESSION_SECRET');
	let sessionSecret: string;
	if (rawSessionSecret && (!isProd || !isWeakOrDefaultSecret(rawSessionSecret))) {
		sessionSecret = rawSessionSecret;
	} else if (!isProd && adminToken) {
		sessionSecret = `${adminToken}:paqi-help-us-default-hmac`;
	} else {
		if (isProd && !warnedEphemeralSecret) {
			warnedEphemeralSecret = true;
			console.warn(
				'[help-us] WARNING: SESSION_SECRET is unset or uses a placeholder in production; generated an ephemeral per-process secret.'
			);
		}
		sessionSecret = getEphemeralFallbackSecret();
	}

	const rawBetterAuthSecret = readEnvStr('BETTER_AUTH_SECRET');
	const betterAuthSecret =
		rawBetterAuthSecret && (!isProd || !isWeakOrDefaultSecret(rawBetterAuthSecret))
			? rawBetterAuthSecret
			: sessionSecret;

	const rawAllowedDomains = readEnvStr('ADMIN_ALLOWED_DOMAINS');
	const adminAllowedDomains = hasEnvKey('ADMIN_ALLOWED_DOMAINS')
		? parseCsvList(rawAllowedDomains)
		: ['pakairquality.com'];
	const adminAllowedEmails = parseCsvList(readEnvStr('ADMIN_ALLOWED_EMAILS'));

	return {
		isProd,
		publicSiteUrl: publicUrlRaw.replace(/\/+$/, ''),
		geminiApiKey: readEnvStr('GEMINI_API_KEY') || readEnvStr('GOOGLE_API_KEY'),
		geminiModel: readEnvStr('GEMINI_MODEL') || 'gemini-4-hydrogen',
		adminToken,
		sessionSecret,
		betterAuthSecret,
		googleClientId: readEnvStr('GOOGLE_CLIENT_ID'),
		googleClientSecret: readEnvStr('GOOGLE_CLIENT_SECRET'),
		adminAllowedDomains,
		adminAllowedEmails,
		dataDir: readEnvStr('DATA_DIR') || './data',
		hawanamaApiBase: (
			readEnvStr('HAWANAMA_API_BASE') ||
			'https://hawanama-152782825429.asia-south1.run.app/api/v1'
		).replace(/\/+$/, ''),
		notifyEmail: readEnvStr('NOTIFY_EMAIL'),
		mailFrom: readEnvStr('MAIL_FROM') || 'PAQI / Hawanama <noreply@hawanama.org>',
		brevoApiKey: readEnvStr('BREVO_API_KEY'),
		resendApiKey: readEnvStr('RESEND_API_KEY')
	};
}
