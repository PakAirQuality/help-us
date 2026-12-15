import { getConfig } from './config';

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

export async function sendMail(
	msg: MailMessage
): Promise<{ transport: 'brevo' | 'resend' | 'console' }> {
	const cfg = getConfig();
	const safeTo = stripHeaderCrLf(msg.to);
	const safeSubject = stripHeaderCrLf(msg.subject).slice(0, 200);
	const safeFrom = stripHeaderCrLf(cfg.mailFrom);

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
				textContent: msg.text
			})
		});
		if (!res.ok) {
			const body = await res.text().catch(() => '');
			throw new Error(`Brevo HTTP ${res.status}: ${body.slice(0, 200)}`);
		}
		return { transport: 'brevo' };
	}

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
				text: msg.text
			})
		});
		if (!res.ok) {
			const body = await res.text().catch(() => '');
			throw new Error(`Resend HTTP ${res.status}: ${body.slice(0, 200)}`);
		}
		return { transport: 'resend' };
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
