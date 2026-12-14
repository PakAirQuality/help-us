import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

let envLoaded = false;
const EPHEMERAL_FALLBACK_SECRET = randomBytes(32).toString('hex');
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

function ensureEnv() {
	if (envLoaded) return;
	envLoaded = true;
	const envPath = resolve(process.cwd(), '.env');
	if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
		try {
			process.loadEnvFile(envPath);
		} catch {
			// Ignore if already loaded or malformed line in dev
		}
	}
}

export function getConfig() {
	ensureEnv();
	const isProd = process.env.NODE_ENV === 'production';
	const rawAdminToken = process.env.ADMIN_TOKEN?.trim() || '';
	const adminToken = rawAdminToken || (isProd ? '' : 'dev-admin-token-change-me');

	const rawSessionSecret = process.env.SESSION_SECRET?.trim() || '';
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
		sessionSecret = EPHEMERAL_FALLBACK_SECRET;
	}

	return {
		isProd,
		publicSiteUrl: (process.env.PUBLIC_SITE_URL?.trim() || 'http://localhost:5173').replace(
			/\/+$/,
			''
		),
		geminiApiKey: process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || '',
		geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen',
		adminToken,
		sessionSecret,
		dataDir: resolve(process.cwd(), process.env.DATA_DIR?.trim() || './data'),
		hawanamaApiBase: (
			process.env.HAWANAMA_API_BASE?.trim() ||
			'https://hawanama-152782825429.asia-south1.run.app/api/v1'
		).replace(/\/+$/, ''),
		notifyEmail: process.env.NOTIFY_EMAIL?.trim() || '',
		mailFrom: process.env.MAIL_FROM?.trim() || 'PAQI / Hawanama <noreply@hawanama.org>',
		brevoApiKey: process.env.BREVO_API_KEY?.trim() || '',
		smtpHost: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
		smtpPort: Number(process.env.SMTP_PORT || 465),
		smtpUser: process.env.SMTP_USER?.trim() || '',
		smtpPass: process.env.SMTP_PASS?.trim() || ''
	};
}
