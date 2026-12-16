import { json } from '@sveltejs/kit';
import { signToken, verifyToken } from '$lib/server/crypto';
import { upsertStep1Attempt, type SubmittedLink } from '$lib/server/db';
import { evaluateStep1Links } from '$lib/server/eval';
import { getClientIp, isHttpsRequest } from '$lib/server/ip';
import { checkRateLimit } from '$lib/server/ratelimit';
import { verifyAndInspectUrl } from '$lib/server/urlcheck';
import { normalizeUserUrl } from '$lib/url';
import type { RequestHandler } from './$types';

interface RawLinkInput {
	url?: unknown;
	why?: unknown;
}

export const POST: RequestHandler = async (event) => {
	const { request, cookies, url } = event;
	if (Number(request.headers.get('content-length') || 0) > 65_536) {
		return json({ error: 'Payload too large.' }, { status: 413 });
	}
	const ip = getClientIp(event);

	const rl = checkRateLimit(`step1:${ip}`, 8, 15 * 60 * 1000);
	if (!rl.allowed) {
		return json(
			{
				error: `Too many verification attempts. Wait ${rl.retryAfterSec}s before trying again.`
			},
			{ status: 429 }
		);
	}

	let body: { links?: RawLinkInput[]; openedNotes?: boolean };
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON payload.' }, { status: 400 });
	}

	const rawLinks = Array.isArray(body.links) ? body.links : [];
	if (rawLinks.length !== 3) {
		return json({ error: 'Submit exactly 3 links.' }, { status: 400 });
	}

	const cleaned: Array<{ url: string; why: string }> = [];
	for (let i = 0; i < 3; i++) {
		const rawUrl = rawLinks[i]?.url;
		const rawWhy = rawLinks[i]?.why;
		const url = typeof rawUrl === 'string' ? normalizeUserUrl(rawUrl, 500) || '' : '';
		const why = typeof rawWhy === 'string' ? rawWhy.trim() : '';
		if (!url) {
			return json(
				{ error: `Link #${i + 1} needs a valid web URL (e.g. https://... or domain.com/...).` },
				{ status: 400 }
			);
		}
		if (!why) {
			return json(
				{ error: `Link #${i + 1} needs a short note explaining why it stood out to you.` },
				{ status: 400 }
			);
		}
		if (why.length > 300) {
			return json(
				{ error: `Keep explanation #${i + 1} under 280 characters (${why.length} entered).` },
				{ status: 400 }
			);
		}
		cleaned.push({ url, why });
	}

	// Ensure all 3 URLs are distinct
	const normalizedInputSet = new Set(
		cleaned.map((c) => c.url.toLowerCase().replace(/\/+$/, ''))
	);
	if (normalizedInputSet.size < 3) {
		return json({ error: 'All 3 links must be distinct URLs.' }, { status: 400 });
	}

	const checked = await Promise.all(cleaned.map((c) => verifyAndInspectUrl(c.url)));
	const submittedLinks: SubmittedLink[] = checked.map((chk, i) => ({
		...chk,
		why: cleaned[i].why
	}));

	const evaluation = await evaluateStep1Links(submittedLinks);

	const inspectedDevtools = Boolean(verifyToken(cookies.get('hw_inspect'), 'inspect'));
	const clearedSky = Boolean(verifyToken(cookies.get('hw_sky'), 'sky'));
	const foundDeckEgg = Boolean(verifyToken(cookies.get('hw_deck_egg'), 'deck_egg'));
	const existingDraft =
		verifyToken(cookies.get('hw_step1'), 'step1')?.sub ||
		verifyToken(cookies.get('hw_draft'), 'draft')?.sub ||
		null;

	// Save every Step 1 attempt (both passes and fails) so nothing entered is discarded
	const candidateId = await upsertStep1Attempt({
		existingDraftId: existingDraft,
		passed: evaluation.pass,
		links: submittedLinks,
		score: evaluation.score,
		feedback: evaluation.feedback_for_candidate,
		internalNotes: evaluation.internal_notes,
		inspectedDevtools,
		clearedSky,
		openedNotes: Boolean(body.openedNotes),
		foundDeckEgg
	});

	const secureCookie = isHttpsRequest(url, request.headers);
	const draftCookie = signToken({
		kind: 'draft',
		sub: candidateId,
		exp: Date.now() + 30 * 24 * 60 * 60 * 1000
	});
	cookies.set('hw_draft', draftCookie, {
		path: '/',
		httpOnly: true,
		secure: secureCookie,
		sameSite: 'lax',
		maxAge: 30 * 24 * 60 * 60
	});

	if (!evaluation.pass) {
		// Never leak numeric score or internal_notes to client
		return json({
			pass: false,
			feedback_for_candidate: evaluation.feedback_for_candidate,
			linkStatuses: submittedLinks.map((l) => ({
				url: l.url,
				reachable: l.reachable,
				title: l.title,
				image: l.image ?? null,
				siteName: l.siteName ?? l.hostname ?? null,
				description: l.description,
				error: l.error
			}))
		});
	}

	const sessionToken = signToken({
		kind: 'step1',
		sub: candidateId,
		exp: Date.now() + 30 * 24 * 60 * 60 * 1000
	});

	cookies.set('hw_step1', sessionToken, {
		path: '/',
		httpOnly: true,
		secure: secureCookie,
		sameSite: 'lax',
		maxAge: 30 * 24 * 60 * 60
	});

	return json({
		pass: true,
		feedback_for_candidate: evaluation.feedback_for_candidate,
		session_token: sessionToken,
		linkStatuses: submittedLinks.map((l) => ({
			url: l.url,
			reachable: l.reachable,
			title: l.title,
			image: l.image ?? null,
			siteName: l.siteName ?? l.hostname ?? null,
			description: l.description,
			error: null
		}))
	});
};
