import { json } from '@sveltejs/kit';
import { signToken, verifyToken } from '$lib/server/crypto';
import { getCandidateById, saveStep2Submission, type SubmittedLink } from '$lib/server/db';
import { evaluateStep2Proposal } from '$lib/server/eval';
import { getClientIp, isHttpsRequest } from '$lib/server/ip';
import { checkRateLimit } from '$lib/server/ratelimit';
import { normalizeUserUrl } from '$lib/url';
import type { RequestHandler } from './$types';

function countWords(text: string): number {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	return trimmed.split(/\s+/).length;
}

export const POST: RequestHandler = async (event) => {
	const { request, cookies, url } = event;
	if (Number(request.headers.get('content-length') || 0) > 65_536) {
		return json({ error: 'Payload too large.' }, { status: 413 });
	}
	const ip = getClientIp(event);

	const rl = checkRateLimit(`step2:${ip}`, 12, 60 * 60 * 1000);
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

	const verified =
		(typeof body.session_token === 'string' && verifyToken(body.session_token, 'step1')) ||
		verifyToken(cookies.get('hw_step1'), 'step1') ||
		verifyToken(cookies.get('hw_draft'), 'draft');

	if (!verified?.sub) {
		return json(
			{
				error: 'Valid Step 1 session required. Complete Step 1 above first.'
			},
			{ status: 403 }
		);
	}

	const existing = await getCandidateById(verified.sub);
	if (!existing) {
		return json({ error: 'Session expired. Please re-run Step 1.' }, { status: 403 });
	}

	const lens = typeof body.lens === 'string' ? body.lens.trim().slice(0, 60) : 'geospatial-ml';
	const problem = typeof body.problem === 'string' ? body.problem.trim() : '';
	const solution = typeof body.solution === 'string' ? body.solution.trim() : '';
	const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 120) : null;
	const email =
		typeof body.email === 'string' && body.email.trim()
			? body.email.trim().toLowerCase().slice(0, 160)
			: null;
	const githubUrl = normalizeUserUrl(body.github_url, 400);
	const linkedinUrl = normalizeUserUrl(body.linkedin_url, 400);
	const repoRef =
		typeof body.repo_ref === 'string' && body.repo_ref.trim()
			? body.repo_ref.trim().slice(0, 300)
			: null;

	const problemWords = countWords(problem);
	const solutionWords = countWords(solution);
	if (problemWords < 5 || problemWords > 350) {
		return json(
			{
				error: `Keep your first answer between 5 and 350 words (${problemWords} words entered).`
			},
			{ status: 400 }
		);
	}
	if (solutionWords < 5 || solutionWords > 400) {
		return json(
			{
				error: `Keep your approach & verification answer between 5 and 400 words (${solutionWords} words entered).`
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

	const saved = await saveStep2Submission({
		id: existing.id,
		name,
		email,
		githubUrl,
		linkedinUrl,
		lens,
		problem,
		solution,
		repoRef,
		score: evaluation.score,
		internalNotes: evaluation.internal_notes,
		inspectedDevtools,
		clearedSky,
		openedNotes: Boolean(body.openedNotes),
		foundDeckEgg,
		awaitingOnPageStep3: true
	});

	if (!saved) {
		return json({ error: 'Application already finalised.' }, { status: 409 });
	}

	// Ensure hw_step1 cookie is freshly set even when recovered via hw_draft
	const refreshedToken = signToken({
		kind: 'step1',
		sub: existing.id,
		exp: Date.now() + 30 * 24 * 60 * 60 * 1000
	});
	cookies.set('hw_step1', refreshedToken, {
		path: '/',
		httpOnly: true,
		secure: isHttpsRequest(url, request.headers),
		sameSite: 'lax',
		maxAge: 30 * 24 * 60 * 60
	});

	return json({
		ok: true,
		step3Unlocked: true,
		session_token: refreshedToken,
		message: 'Step 02 saved — complete Step 03 right below.'
	});
};
