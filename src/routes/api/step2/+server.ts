import { json } from '@sveltejs/kit';
import { getConfig } from '$lib/server/config';
import { verifyToken } from '$lib/server/crypto';
import { getCandidateById, saveStep2Submission, type SubmittedLink } from '$lib/server/db';
import { evaluateStep2Proposal } from '$lib/server/eval';
import { sendMail } from '$lib/server/mail';
import { checkRateLimit } from '$lib/server/ratelimit';
import type { RequestHandler } from './$types';

function countWords(text: string): number {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	return trimmed.split(/\s+/).length;
}

export const POST: RequestHandler = async ({ request, cookies, getClientAddress }) => {
	let ip = 'local';
	try {
		ip = getClientAddress();
	} catch {
		// Ignore when client address is unavailable in tests
	}

	const rl = checkRateLimit(`step2:${ip}`, 5, 60 * 60 * 1000);
	if (!rl.allowed) {
		return json(
			{ error: `Rate limit reached. Try again in ${rl.retryAfterSec}s.` },
			{ status: 429 }
		);
	}

	let body: Record<string, unknown>;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON payload.' }, { status: 400 });
	}

	const rawToken =
		(typeof body.session_token === 'string' && body.session_token) || cookies.get('hw_step1');
	const verified = verifyToken(rawToken, 'step1');
	if (!verified?.sub) {
		return json(
			{
				error:
					'Valid Step 1 session required. Complete Step 1 above first (unhiding CSS will not mint an HMAC token).'
			},
			{ status: 403 }
		);
	}

	const existing = getCandidateById(verified.sub);
	if (!existing) {
		return json({ error: 'Session expired. Please re-run Step 1.' }, { status: 403 });
	}

	const name = typeof body.name === 'string' ? body.name.trim() : '';
	const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
	const githubUrl = typeof body.github_url === 'string' ? body.github_url.trim() : '';
	const lens = typeof body.lens === 'string' ? body.lens.trim().slice(0, 60) : 'engineering-ml';
	const problem = typeof body.problem === 'string' ? body.problem.trim() : '';
	const solution = typeof body.solution === 'string' ? body.solution.trim() : '';
	const repoRef =
		typeof body.repo_ref === 'string' && body.repo_ref.trim()
			? body.repo_ref.trim().slice(0, 300)
			: null;

	if (!name || name.length > 120) {
		return json({ error: 'Enter your name.' }, { status: 400 });
	}
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
		return json({ error: 'Enter a valid email address so we can send Step 3.' }, { status: 400 });
	}

	try {
		const u = new URL(githubUrl);
		if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('protocol');
	} catch {
		return json(
			{ error: 'Enter a valid GitHub, portfolio, or published work URL (include https://).' },
			{ status: 400 }
		);
	}

	const problemWords = countWords(problem);
	const solutionWords = countWords(solution);
	if (problemWords < 12 || problemWords > 165) {
		return json(
			{
				error: `Keep the problem statement between 12 and 150 words (${problemWords} words entered).`
			},
			{ status: 400 }
		);
	}
	if (solutionWords < 15 || solutionWords > 220) {
		return json(
			{
				error: `Keep your proposed approach between 15 and 200 words (${solutionWords} words entered).`
			},
			{ status: 400 }
		);
	}

	let links: SubmittedLink[] = [];
	try {
		links = JSON.parse(existing.links_json) as SubmittedLink[];
	} catch {
		links = [];
	}

	const evaluation = await evaluateStep2Proposal({
		lens,
		problem,
		solution,
		githubUrl,
		repoRef,
		links
	});

	const inspectedDevtools = Boolean(verifyToken(cookies.get('hw_inspect'), 'inspect'));
	const clearedSky = Boolean(verifyToken(cookies.get('hw_sky'), 'sky'));
	const foundDeckEgg = Boolean(verifyToken(cookies.get('hw_deck_egg'), 'deck_egg'));

	const saved = saveStep2Submission({
		id: existing.id,
		name,
		email,
		githubUrl,
		lens,
		problem,
		solution,
		repoRef,
		score: evaluation.score,
		internalNotes: evaluation.internal_notes,
		inspectedDevtools,
		clearedSky,
		openedNotes: Boolean(body.openedNotes),
		foundDeckEgg
	});

	if (!saved) {
		return json({ error: 'Proposal already locked for review.' }, { status: 409 });
	}

	const cfg = getConfig();
	if (cfg.notifyEmail) {
		sendMail({
			to: cfg.notifyEmail,
			subject: `[PAQI help-us] Step 2 proposal from ${name} (${lens})`,
			text: [
				`Name:   ${name}`,
				`Email:  ${email}`,
				`Work:   ${githubUrl}`,
				`Lens:   ${lens}`,
				`Signals: step1=${existing.step1_score}/10 | step2=${evaluation.score}/10 | devtools=${inspectedDevtools} | sky=${clearedSky}`,
				'',
				'--- Problem ---',
				problem,
				'',
				'--- Approach & Verification ---',
				solution,
				'',
				'--- Agent Triage ---',
				evaluation.internal_notes,
				'',
				`Review & send Step 3 question: ${cfg.publicSiteUrl}/admin`
			].join('\n')
		}).catch((err) => console.error('[help-us] notifyEmail failed:', err));
	}

	return json({
		ok: true,
		message:
			'Received. Someone on the PAQI team reads every proposal directly — watch your email for a follow-up question from us and your Step 3 link.'
	});
};
