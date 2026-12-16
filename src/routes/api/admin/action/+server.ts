import { json } from '@sveltejs/kit';
import { resolveAdminAuth } from '$lib/server/auth';
import { getConfig } from '$lib/server/config';
import { signToken, verifyAdminSecret } from '$lib/server/crypto';
import {
	approveCandidateForStep3,
	createManualPoolCandidate,
	POOL_STAGES,
	rejectCandidate,
	updateCandidatePoolMeta,
	type PoolStage
} from '$lib/server/db';
import { getClientIp, isHttpsRequest } from '$lib/server/ip';
import { sendMail } from '$lib/server/mail';
import { checkRateLimit } from '$lib/server/ratelimit';
import { normalizeUserUrl, safeExternalHttpUrl } from '$lib/url';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { request, cookies, url } = event;
	if (Number(request.headers.get('content-length') || 0) > 65_536) {
		return json({ error: 'Payload too large.' }, { status: 413 });
	}

	let body: Record<string, unknown>;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON.' }, { status: 400 });
	}

	const action = String(body.action || '');

	if (action === 'login') {
		const ip = getClientIp(event);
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
			secure: isHttpsRequest(url, request.headers),
			sameSite: 'lax',
			maxAge: 14 * 24 * 60 * 60
		});
		return json({ ok: true });
	}

	if (action === 'logout') {
		cookies.delete('hw_admin', { path: '/' });
		return json({ ok: true });
	}

	const auth = await resolveAdminAuth(event);
	if (!auth.authenticated) {
		return json({ error: 'Unauthorized.' }, { status: 401 });
	}

	if (action === 'add_manual') {
		const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
		if (!name) {
			return json({ error: 'Candidate name is required.' }, { status: 400 });
		}
		const rawGithubInput = typeof body.github_url === 'string' ? body.github_url.trim() : '';
		const safeGithub = rawGithubInput ? normalizeUserUrl(rawGithubInput, 400) : null;
		if (rawGithubInput && !safeGithub) {
			return json(
				{ error: 'Portfolio / GitHub URL must be a valid web link (e.g. github.com/...).' },
				{ status: 400 }
			);
		}
		const rawLinkedinInput =
			typeof body.linkedin_url === 'string' ? body.linkedin_url.trim() : '';
		const safeLinkedin = rawLinkedinInput ? normalizeUserUrl(rawLinkedinInput, 400) : null;
		if (rawLinkedinInput && !safeLinkedin) {
			return json(
				{ error: 'LinkedIn URL must be a valid web link (e.g. linkedin.com/in/...).' },
				{ status: 400 }
			);
		}
		const rawStage =
			typeof body.pool_stage === 'string' ? (body.pool_stage as PoolStage) : 'FUTURE_POOL';
		const created = await createManualPoolCandidate({
			name,
			email: typeof body.email === 'string' ? body.email.trim().slice(0, 160) : null,
			githubUrl: safeGithub,
			linkedinUrl: safeLinkedin,
			lens: typeof body.lens === 'string' ? body.lens.trim().slice(0, 60) : 'geospatial-ml',
			poolStage: POOL_STAGES.includes(rawStage) ? rawStage : 'FUTURE_POOL',
			problem: typeof body.problem === 'string' ? body.problem.trim().slice(0, 2500) : null,
			whyAirPollution:
				typeof body.why_air_pollution === 'string'
					? body.why_air_pollution.trim().slice(0, 3500)
					: null,
			reviewerNotes:
				typeof body.reviewer_notes === 'string'
					? body.reviewer_notes.trim().slice(0, 2500)
					: null
		});
		return json({ ok: true, id: created.id });
	}

	const candidateId = typeof body.id === 'string' ? body.id.trim() : '';
	if (!candidateId) {
		return json({ error: 'Missing candidate id.' }, { status: 400 });
	}

	if (action === 'update_pool') {
		const rawStage =
			typeof body.pool_stage === 'string' && POOL_STAGES.includes(body.pool_stage as PoolStage)
				? (body.pool_stage as PoolStage)
				: undefined;
		const reviewerNotes =
			typeof body.reviewer_notes === 'string' ? body.reviewer_notes.slice(0, 2500) : undefined;
		const updated = await updateCandidatePoolMeta({
			id: candidateId,
			poolStage: rawStage,
			reviewerNotes
		});
		if (!updated) {
			return json({ error: 'Candidate not found.' }, { status: 404 });
		}
		return json({ ok: true, pool_stage: updated.pool_stage, updated_at: updated.updated_at });
	}

	if (action === 'reject') {
		await rejectCandidate(candidateId);
		return json({ ok: true });
	}

	if (action === 'approve') {
		const humanQuestion =
			typeof body.human_question === 'string' ? body.human_question.trim() : null;
		const approved = await approveCandidateForStep3(candidateId, humanQuestion);
		if (!approved) {
			return json({ error: 'Candidate not found.' }, { status: 404 });
		}

		const cfg = getConfig();
		const magicUrl = `${cfg.publicSiteUrl}/?ticket=${encodeURIComponent(approved.ticket)}`;
		let mailTransport: 'cloudflare' | 'resend' | 'brevo' | 'console' | 'failed' = 'console';

		if (approved.candidate.email) {
			const alreadyCompleted = Boolean(
				approved.candidate.cv_filename && approved.candidate.why_air_pollution
			);
			const lines = [
				`Hi ${approved.candidate.name || 'there'},`,
				'',
				alreadyCompleted
					? 'We read your application and CV for PAQI / Hawanama and have a quick follow-up question from our team.'
					: 'We read your proposal for PAQI / Hawanama and would like to invite you to complete the final step.',
				''
			];
			if (humanQuestion) {
				lines.push('Question from PAQI:', `> ${humanQuestion}`, '');
			}
			lines.push(
				alreadyCompleted
					? 'Reply directly on our page using your private link:'
					: 'Open your private link to reply, share a 200-word note on why you want to work on air pollution, and attach your CV:',
				magicUrl,
				'',
				'Abid & the PAQI / Hawanama team',
				'https://pakairquality.com · https://hawanama.org'
			);

			try {
				const sent = await sendMail({
					to: approved.candidate.email,
					subject: alreadyCompleted
						? 'PAQI / Hawanama — follow-up question from our team'
						: 'PAQI / Hawanama — Step 3 & follow-up question',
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
