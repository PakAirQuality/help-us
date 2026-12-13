import nodemailer from 'nodemailer';
import { getConfig } from './config';

export interface MailMessage {
	to: string;
	subject: string;
	text: string;
}

function parseFrom(raw: string): { name: string; email: string } {
	const match = raw.match(/^(.*?)<([^>]+)>$/);
	if (match) {
		return {
			name: match[1].trim().replace(/^"|"$/g, '') || 'PAQI / Hawanama',
			email: match[2].trim()
		};
	}
	return { name: 'PAQI / Hawanama', email: raw.trim() };
}

export async function sendMail(msg: MailMessage): Promise<{ transport: 'brevo' | 'smtp' | 'console' }> {
	const cfg = getConfig();

	if (cfg.brevoApiKey) {
		const sender = parseFrom(cfg.mailFrom);
		const res = await fetch('https://api.brevo.com/v3/smtp/email', {
			method: 'POST',
			headers: {
				'api-key': cfg.brevoApiKey,
				'content-type': 'application/json',
				accept: 'application/json'
			},
			body: JSON.stringify({
				sender,
				to: [{ email: msg.to }],
				subject: msg.subject,
				textContent: msg.text
			})
		});
		if (!res.ok) {
			const body = await res.text().catch(() => '');
			throw new Error(`Brevo HTTP ${res.status}: ${body.slice(0, 200)}`);
		}
		return { transport: 'brevo' };
	}

	if (cfg.smtpUser && cfg.smtpPass) {
		const transporter = nodemailer.createTransport({
			host: cfg.smtpHost,
			port: cfg.smtpPort,
			secure: cfg.smtpPort === 465,
			auth: {
				user: cfg.smtpUser,
				pass: cfg.smtpPass
			}
		});
		await transporter.sendMail({
			from: cfg.mailFrom,
			to: msg.to,
			subject: msg.subject,
			text: msg.text
		});
		return { transport: 'smtp' };
	}

	// Clean local/dev console fallback — zero external email account required to run locally
	console.log(
		`\n┌─ [help-us mail → console fallback] ──────────────────────────────\n` +
			`│ To:      ${msg.to}\n` +
			`│ Subject: ${msg.subject}\n` +
			`├──────────────────────────────────────────────────────────────────\n` +
			msg.text
				.split('\n')
				.map((l) => `│ ${l}`)
				.join('\n') +
			`\n└──────────────────────────────────────────────────────────────────\n`
	);
	return { transport: 'console' };
}
