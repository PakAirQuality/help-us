import { json } from '@sveltejs/kit';
import { signToken, verifyToken } from '$lib/server/crypto';
import { saveCandidateDraft, saveStep3Draft } from '$lib/server/db';
import { getClientIp, isHttpsRequest } from '$lib/server/ip';
import { checkRateLimit } from '$lib/server/ratelimit';
import { sanitizeSocialImageUrl } from '$lib/server/urlcheck';
import { safeExternalHttpUrl } from '$lib/url';
import type { RequestHandler } from './$types';

const MAX_JSON_BYTES = 65_536;
const DANGEROUS_SCHEME_RE = /^\s*(javascript|data|vbscript|file|blob):/i;

function cleanStr(val: unknown, maxLen: number): string | null {
	if (typeof val !== 'string') return null;
	return val.slice(0, maxLen);
}

function cleanDraftUrl(val: unknown, maxLen: number): string {
	if (typeof val !== 'string') return '';
	const trimmed = val.trim().slice(0, maxLen);
	if (!trimmed || DANGEROUS_SCHEME_RE.test(trimmed)) return '';
	return trimmed;
}

function countWords(text: string | null): number | null {
	if (!text) return null;
	const t = text.trim();
	return t ? t.split(/\s+/).length : 0;
}

export const POST: RequestHandler = async (event) => {
	const { request, cookies, url } = event;
	const contentLen = Number(request.headers.get('content-length') || 0);
	if (contentLen > MAX_JSON_BYTES) {
		return json({ error: 'Draft payload too large.' }, { status: 413 });
	}

	const ip = getClientIp(event);
	const rl = checkRateLimit(`draft:${ip}`, 90, 10 * 60 * 1000);
	if (!rl.allowed) {
		return json({ ok: false, retryAfterSec: rl.retryAfterSec }, { status: 429 });
	}

	let body: Record<string, unknown>;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON.' }, { status: 400 });
	}

	// Step 3 draft sync (authenticated by secret ticket)
	if (typeof body.ticket === 'string' && body.ticket.trim()) {
		const why = cleanStr(body.why_air_pollution, 4000);
		const saved = await saveStep3Draft({
			ticket: body.ticket.trim(),
			humanAnswer: cleanStr(body.human_answer, 2500),
			whyAirPollution: why,
			whyWordCount: countWords(why)
		});
		return json({ ok: saved, savedAt: new Date().toISOString() });
	}

	// Step 1 & Step 2 draft sync
	const step1Token =
		(typeof body.session_token === 'string' && verifyToken(body.session_token, 'step1')) ||
		verifyToken(cookies.get('hw_step1'), 'step1');
	const draftToken = verifyToken(cookies.get('hw_draft'), 'draft');
	const existingId = step1Token?.sub || draftToken?.sub || null;

	let links: Array<{ url: string; why: string; title?: string | null; image?: string | null }> | undefined;
	if (Array.isArray(body.links)) {
		links = body.links.slice(0, 3).map((item) => {
			const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
			const linkUrl = cleanDraftUrl(obj.url, 500);
			const validBase = safeExternalHttpUrl(linkUrl);
			const rawImage = cleanStr(obj.image, 1000);
			return {
				url: linkUrl,
				why: cleanStr(obj.why, 240) || '',
				title: cleanStr(obj.title, 180),
				image: validBase && rawImage ? sanitizeSocialImageUrl(rawImage, validBase) : null
			};
		});
	}

	const inspectedDevtools = Boolean(verifyToken(cookies.get('hw_inspect'), 'inspect'));
	const clearedSky = Boolean(verifyToken(cookies.get('hw_sky'), 'sky'));
	const foundDeckEgg = Boolean(verifyToken(cookies.get('hw_deck_egg'), 'deck_egg'));

	const rawGithub = cleanDraftUrl(body.github_url, 400);
	const rawLinkedin = cleanDraftUrl(body.linkedin_url, 400);
	const id = await saveCandidateDraft({
		existingId,
		links,
		name: cleanStr(body.name, 120),
		email: cleanStr(body.email, 160),
		githubUrl: rawGithub || null,
		linkedinUrl: rawLinkedin || null,
		lens: cleanStr(body.lens, 60),
		problem: cleanStr(body.problem, 2500),
		solution: cleanStr(body.solution, 3000),
		repoRef: cleanStr(body.repo_ref, 300),
		inspectedDevtools,
		clearedSky,
		openedNotes: Boolean(body.openedNotes),
		foundDeckEgg
	});

	if (id && id !== draftToken?.sub) {
		const signed = signToken({
			kind: 'draft',
			sub: id,
			exp: Date.now() + 30 * 24 * 60 * 60 * 1000
		});
		cookies.set('hw_draft', signed, {
			path: '/',
			httpOnly: true,
			secure: isHttpsRequest(url, request.headers),
			sameSite: 'lax',
			maxAge: 30 * 24 * 60 * 60
		});
	}

	return json({ ok: Boolean(id), savedAt: new Date().toISOString() });
};
