import { getConfig, getPlatformEnv } from './config';

export interface MailMessage {
	to: string;
	subject: string;
	text: string;
}

function stripHeaderCrLf(raw: string): string {
	return raw.replace(/[\r\n]+/g, ' ').trim();
}

function parseFrom(raw: string): { name: string; email: string } {
	const clean = stripHeaderCrLf(raw);
	const match = clean.match(/^(.*?)<([^>]+)>$/);
	if (match) {
		return {
			name: match[1].trim().replace(/^"|"$/g, '') || 'PAQI / Hawanama',
			email: match[2].trim()
		};
	}
	return { name: 'PAQI / Hawanama', email: clean };
}

function escapeHtml(raw: string): string {
	return raw
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function linkifyLine(escapedLine: string): string {
	return escapedLine.replace(
		/https?:\/\/[^\s<>"')]+/g,
		(url) => `<a href="${url}" style="color:#0f766e;">${url}</a>`
	);
}

/**
 * Converts plain-text email into clean, minimal HTML so both text and html
 * bodies are sent (recommended by Cloudflare Email Service for deliverability).
 */
export function textToSimpleHtml(text: string): string {
	const blocks = text.trim().split(/\r?\n\r?\n+/);
	const rendered = blocks
		.map((block) => {
			const lines = block.split(/\r?\n/);
			if (lines.every((l) => l.trimStart().startsWith('>'))) {
				const inner = lines
					.map((l) => linkifyLine(escapeHtml(l.replace(/^\s*>\s?/, ''))))
					.join('<br />');
				return `<blockquote style="margin:12px 0;padding:8px 12px;border-left:3px solid #0f766e;background:#f4f7f6;">${inner}</blockquote>`;
			}
			const inner = lines.map((l) => linkifyLine(escapeHtml(l))).join('<br />');
			return `<p style="margin:0 0 12px 0;">${inner}</p>`;
		})
		.join('');
	return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;line-height:1.55;color:#111827;max-width:600px;">${rendered}</div>`;
}

export async function sendMail(
	msg: MailMessage
): Promise<{ transport: 'cloudflare' | 'resend' | 'brevo' | 'console' }> {
	const cfg = getConfig();
	const safeTo = stripHeaderCrLf(msg.to);
	const safeSubject = stripHeaderCrLf(msg.subject).slice(0, 200);
	const safeFrom = stripHeaderCrLf(cfg.mailFrom);
	const html = textToSimpleHtml(msg.text);

	// 1. Primary: Cloudflare Email Sending binding (env.EMAIL)
	const cfEmail = getPlatformEnv()?.EMAIL;
	let cfError: unknown = null;
	if (cfEmail) {
		try {
			const sender = parseFrom(safeFrom);
			await cfEmail.send({
				from: { email: sender.email, name: sender.name },
				to: safeTo,
				subject: safeSubject,
				text: msg.text,
				html
			});
			return { transport: 'cloudflare' };
		} catch (err) {
			cfError = err;
			console.warn('[help-us] Cloudflare Email Sending failed; checking fallbacks:', err);
		}
	}

	// 2. Fallback: Resend API
	if (cfg.resendApiKey) {
		const res = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			signal: AbortSignal.timeout(8000),
			headers: {
				authorization: `Bearer ${cfg.resendApiKey}`,
				'content-type': 'application/json'
			},
			body: JSON.stringify({
				from: safeFrom,
				to: [safeTo],
				subject: safeSubject,
				text: msg.text,
				html
			})
		});
		if (!res.ok) {
			const body = await res.text().catch(() => '');
			throw new Error(`Resend HTTP ${res.status}: ${body.slice(0, 200)}`);
		}
		return { transport: 'resend' };
	}

	// 3. Optional secondary fallback: Brevo API
	if (cfg.brevoApiKey) {
		const sender = parseFrom(safeFrom);
		const res = await fetch('https://api.brevo.com/v3/smtp/email', {
			method: 'POST',
			signal: AbortSignal.timeout(8000),
			headers: {
				'api-key': cfg.brevoApiKey,
				'content-type': 'application/json',
				accept: 'application/json'
			},
			body: JSON.stringify({
				sender,
				to: [{ email: safeTo }],
				subject: safeSubject,
				textContent: msg.text,
				htmlContent: html
			})
		});
		if (!res.ok) {
			const body = await res.text().catch(() => '');
			throw new Error(`Brevo HTTP ${res.status}: ${body.slice(0, 200)}`);
		}
		return { transport: 'brevo' };
	}

	if (cfError) {
		throw cfError;
	}

	// Clean local/dev console fallback — zero external email account required to run locally
	console.log(
		`\n┌─ [help-us mail → console fallback] ──────────────────────────────\n` +
			`│ To:      ${safeTo}\n` +
			`│ Subject: ${safeSubject}\n` +
			`├──────────────────────────────────────────────────────────────────\n` +
			msg.text
				.split('\n')
				.map((l) => `│ ${l}`)
				.join('\n') +
			`\n└──────────────────────────────────────────────────────────────────\n`
	);
	return { transport: 'console' };
}
