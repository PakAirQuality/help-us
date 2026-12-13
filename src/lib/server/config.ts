import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

let envLoaded = false;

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
	const adminToken = process.env.ADMIN_TOKEN?.trim() || 'dev-admin-token-change-me';
	const sessionSecret =
		process.env.SESSION_SECRET?.trim() || `${adminToken}:paqi-help-us-default-hmac`;

	return {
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
