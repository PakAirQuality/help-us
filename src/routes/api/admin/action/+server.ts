import { json } from '@sveltejs/kit';
import { getConfig } from '$lib/server/config';
import { signToken, verifyAdminSecret, verifyToken } from '$lib/server/crypto';
import { approveCandidateForStep3, rejectCandidate } from '$lib/server/db';
import { sendMail } from '$lib/server/mail';
import { checkRateLimit } from '$lib/server/ratelimit';
import type { RequestHandler } from './$types';

function isAuthorized(cookiesGet: (name: string) => string | undefined, authHeader: string | null) {
	if (verifyToken(cookiesGet('hw_admin'), 'admin')) return true;
	if (authHeader?.startsWith('Bearer ')) {
		return verifyAdminSecret(authHeader.slice(7));
	}
	return false;
}

export const POST: RequestHandler = async ({ request, cookies, url, getClientAddress }) => {
	let body: Record<string, unknown>;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON.' }, { status: 400 });
	}

	const action = String(body.action || '');

	if (action === 'login') {
		let ip = 'local';
		try {
			ip = getClientAddress();
		} catch {
			// Ignore when unavailable in tests
		}
		const rl = checkRateLimit(`admin-login:${ip}`, 10, 15 * 60 * 1000);
		if (!rl.allowed) {
			return json(
				{ error: `Too many sign-in attempts. Retry in ${rl.retryAfterSec}s.` },
				{ status: 429 }
			);
		}

		const tokenInput = typeof body.token === 'string' ? body.token : '';
		if (!verifyAdminSecret(tokenInput)) {
			return json({ error: 'Invalid ADMIN_TOKEN.' }, { status: 401 });
		}
		const adminCookie = signToken({
			kind: 'admin',
			exp: Date.now() + 14 * 24 * 60 * 60 * 1000
		});
		cookies.set('hw_admin', adminCookie, {
			path: '/',
			httpOnly: true,
			secure: url.protocol === 'https:',
			sameSite: 'lax',
			maxAge: 14 * 24 * 60 * 60
		});
		return json({ ok: true });
	}

	if (action === 'logout') {
		cookies.delete('hw_admin', { path: '/' });
		return json({ ok: true });
	}

	if (!isAuthorized((n) => cookies.get(n), request.headers.get('authorization'))) {
		return json({ error: 'Unauthorized.' }, { status: 401 });
	}

	const candidateId = typeof body.id === 'string' ? body.id.trim() : '';
	if (!candidateId) {
		return json({ error: 'Missing candidate id.' }, { status: 400 });
	}

	if (action === 'reject') {
		rejectCandidate(candidateId);
		return json({ ok: true });
	}

	if (action === 'approve') {
		const humanQuestion =
			typeof body.human_question === 'string' ? body.human_question.trim() : null;
		const approved = approveCandidateForStep3(candidateId, humanQuestion);
		if (!approved) {
			return json({ error: 'Candidate not found.' }, { status: 404 });
		}

		const cfg = getConfig();
		const magicUrl = `${cfg.publicSiteUrl}/?ticket=${encodeURIComponent(approved.ticket)}`;
		let mailTransport: 'brevo' | 'smtp' | 'console' | 'failed' = 'console';

		if (approved.candidate.email) {
			const lines = [
				`Hi ${approved.candidate.name || 'there'},`,
				'',
				'We read your Step 2 proposal for PAQI / Hawanama and would like to invite you to complete the final step.',
				''
			];
			if (humanQuestion) {
				lines.push('Follow-up question from our team:', `> ${humanQuestion}`, '');
			}
			lines.push(
				'Open your private Step 3 link to reply, share a short 200-word note on why you want to work on air pollution, and attach your CV:',
				magicUrl,
				'',
				'Abid & the PAQI / Hawanama team',
				'https://pakairquality.com · https://hawanama.org'
			);

			try {
				const sent = await sendMail({
					to: approved.candidate.email,
					subject: 'PAQI / Hawanama — Step 3 & follow-up question',
					text: lines.join('\n')
				});
				mailTransport = sent.transport;
			} catch (err) {
				console.error('[help-us] Step 3 email send failed:', err);
				mailTransport = 'failed';
			}
		}

		return json({
			ok: true,
			ticket: approved.ticket,
			magicUrl,
			mailTransport
		});
	}

	return json({ error: 'Unknown action.' }, { status: 400 });
};
